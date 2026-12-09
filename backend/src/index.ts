/**
 * WhisperDesk Managed Backend (Cloudflare Worker)
 * - Paystack USD checkout initialization, verification & webhook provisioning
 * - Server-side 5 min/day free tier enforcement per deviceId + UTC date
 * - License key activation & verification
 * - Managed Gemini AI proxy (transcription, streaming answers, screen vision, summary)
 */

export interface Env {
  WHISPERDESK_KV: KVNamespace;
  GEMINI_API_KEY: string;
  PAYSTACK_SECRET_KEY: string;
  RESEND_API_KEY?: string;
  ADMIN_ANALYTICS_KEY?: string;
  FROM_EMAIL?: string;
  PUBLIC_SITE_URL: string;
  DOWNLOAD_URL?: string;
  PORTABLE_DOWNLOAD_URL?: string;
  FREE_DAILY_SECONDS?: string;
  USD_TO_KES_RATE?: string;
}

type PlanId = '1m' | '6m' | '1y';

interface PlanConfig {
  id: PlanId;
  name: string;
  usdPrice: number; // Displayed in USD in app & website ($5, $25, $40)
  durationDays: number;
}

const PLANS: Record<PlanId, PlanConfig> = {
  '1m': { id: '1m', name: '1 Month Unlimited', usdPrice: 5, durationDays: 30 },
  '6m': { id: '6m', name: '6 Months Unlimited', usdPrice: 25, durationDays: 180 },
  '1y': { id: '1y', name: '1 Year Unlimited', usdPrice: 40, durationDays: 365 },
};

function getKesSubunits(plan: PlanConfig, env: Env): number {
  const rate = Math.max(1, Number(env.USD_TO_KES_RATE || '130'));
  return Math.round(plan.usdPrice * rate * 100); // Paystack KES amount in cents
}

function inferPlanFromKesAmount(amountSubunits: number, env: Env): PlanId {
  if (amountSubunits >= getKesSubunits(PLANS['1y'], env) * 0.9) return '1y';
  if (amountSubunits >= getKesSubunits(PLANS['6m'], env) * 0.9) return '6m';
  return '1m';
}

interface LicenseRecord {
  key: string;
  email: string;
  plan: PlanId;
  planName: string;
  reference: string;
  referralCode?: string;
  createdAt: string;
  expiresAt: string;
  devices: string[];
}

interface AffiliateRecord {
  code: string;
  email: string;
  payoutMethod: string;
  commissionRate: number;
  clicks: number;
  referrals: number;
  salesCount: number;
  totalSalesUsd: number;
  earnedUsd: number;
  paidUsd: number;
  createdAt: string;
}

const REFERRAL_COMMISSION_RATE = 0.3;

interface Entitlement {
  tier: 'pro' | 'free';
  plan: PlanId | 'free';
  planName: string;
  expiresAt: string | null;
  freeSecondsTotal: number;
  freeSecondsUsed: number;
  freeSecondsRemaining: number;
  allowed: boolean;
}

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const FAST_STT_MODEL = 'gemini-3.5-flash-lite';
const MAX_DEVICES_PER_LICENSE = 2;

const PRESET_INSTRUCTIONS: Record<string, string> = {
  interview:
    'You are WhisperDesk, a real-time interview copilot. Give crisp, natural, speakable answers in first person ("I...") using bullet points so the user can glance and speak fluently. Keep answers concise (3-6 sharp bullets or a short structured STAR response).',
  meeting:
    'You are WhisperDesk, a real-time meeting assistant. Provide concise, actionable answers, key talking points, and clarifications based on the live discussion using bullet points.',
  sales:
    'You are WhisperDesk, a real-time sales & discovery call assistant. Handle objections smoothly, highlight value propositions, and suggest sharp follow-up discovery questions.',
  coding:
    'You are WhisperDesk, a real-time technical & coding interview assistant. Provide clear approach explanations, time/space complexity, edge cases, and clean concise code.',
  custom:
    'You are WhisperDesk, a helpful real-time desktop assistant. Follow the user custom context closely and keep responses clear, structured, and scannable.',
};

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Device-Id, X-License-Key, X-Admin-Key',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

function generateLicenseKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const parts: string[] = [];
  for (let i = 0; i < 4; i++) {
    let chunk = '';
    for (let j = 0; j < 4; j++) {
      chunk += alphabet[bytes[i * 4 + j] % alphabet.length];
    }
    parts.push(chunk);
  }
  return `WD-${parts.join('-')}`;
}

async function verifyPaystackSignature(
  rawBody: string,
  signature: string | null,
  secret: string
): Promise<boolean> {
  if (!signature || !secret) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(rawBody));
  const hex = [...new Uint8Array(sigBuf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return hex.toLowerCase() === signature.toLowerCase();
}

async function sendLicenseEmail(
  env: Env,
  record: LicenseRecord,
  overrideTo?: string
): Promise<{ ok: boolean; id?: string; error?: string }> {
  const toEmail = (overrideTo || record.email || '').trim();
  if (!env.RESEND_API_KEY) return { ok: false, error: 'RESEND_API_KEY is not configured.' };
  if (!toEmail || !toEmail.includes('@')) return { ok: false, error: 'Invalid recipient email.' };
  const from = env.FROM_EMAIL || 'WhisperDesk <licenses@gifsticker.site>';
  const siteUrl = (env.PUBLIC_SITE_URL || 'https://whisperdesk.pages.dev').replace(/\/+$/, '');
  const downloadUrl =
    env.DOWNLOAD_URL ||
    'https://github.com/yenmulla/whisperdesk/releases/download/v1.1.5/WhisperDesk.Setup.1.1.5.exe';
  const portableUrl =
    env.PORTABLE_DOWNLOAD_URL ||
    'https://github.com/yenmulla/whisperdesk/releases/download/v1.1.5/WhisperDesk.1.1.5.exe';
  const macArmUrl =
    'https://github.com/yenmulla/whisperdesk/releases/download/v1.1.5/WhisperDesk-1.1.5-arm64.dmg';
  const macIntelUrl =
    'https://github.com/yenmulla/whisperdesk/releases/download/v1.1.5/WhisperDesk-1.1.5-x64.dmg';
  const expDate = new Date(record.expiresAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Your WhisperDesk Pro License Key</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f4f5;font-family:'Segoe UI',Inter,system-ui,-apple-system,sans-serif;color:#0a0a0a;-webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f4f5;padding:32px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e5e5e5;border-radius:14px;overflow:hidden;">
            <!-- Top Header -->
            <tr>
              <td style="padding:24px 28px;border-bottom:1px solid #e5e5e5;background-color:#ffffff;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td align="left" valign="middle">
                      <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                          <td valign="middle" style="padding-right:10px;">
                            <img src="${siteUrl}/icon.png" width="32" height="32" alt="WhisperDesk" style="display:block;border-radius:8px;border:1px solid #e5e5e5;" />
                          </td>
                          <td valign="middle" style="font-size:16px;font-weight:700;letter-spacing:-0.02em;color:#0a0a0a;">
                            Whisper<span style="font-weight:400;color:#525252;">Desk</span>
                          </td>
                        </tr>
                      </table>
                    </td>
                    <td align="right" valign="middle">
                      <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#0a0a0a;color:#ffffff;font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">
                        PRO LICENSE
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Main Content -->
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 8px 0;font-size:22px;line-height:1.25;font-weight:800;letter-spacing:-0.03em;color:#0a0a0a;">
                  You're upgraded to WhisperDesk Pro.
                </h1>
                <p style="margin:0 0 22px 0;font-size:14px;line-height:1.55;color:#525252;">
                  Your payment is confirmed. Unlimited live listening, start-to-end question detection, and instant screen vision are now unlocked.
                </p>

                <!-- 3-Column Summary Strip -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:20px;border:1px solid #e5e5e5;border-radius:10px;background-color:#fafafa;">
                  <tr>
                    <td width="34%" valign="top" style="padding:12px 14px;border-right:1px solid #e5e5e5;">
                      <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#737373;margin-bottom:4px;">Plan</div>
                      <div style="font-size:13px;font-weight:700;color:#0a0a0a;">${record.planName}</div>
                    </td>
                    <td width="33%" valign="top" style="padding:12px 14px;border-right:1px solid #e5e5e5;">
                      <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#737373;margin-bottom:4px;">Valid Until</div>
                      <div style="font-size:13px;font-weight:700;color:#0a0a0a;">${expDate}</div>
                    </td>
                    <td width="33%" valign="top" style="padding:12px 14px;">
                      <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#737373;margin-bottom:4px;">Devices</div>
                      <div style="font-size:13px;font-weight:700;color:#0a0a0a;">Up to ${MAX_DEVICES_PER_LICENSE} PCs</div>
                    </td>
                  </tr>
                </table>

                <!-- License Key Card -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:22px;background-color:#0a0a0a;border-radius:12px;">
                  <tr>
                    <td align="center" style="padding:20px 16px;">
                      <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.14em;color:#a3a3a3;margin-bottom:8px;">
                        Your License Key
                      </div>
                      <div style="font-family:Consolas,'Courier New',monospace;font-size:21px;font-weight:700;letter-spacing:0.06em;color:#ffffff;word-break:break-all;">
                        ${record.key}
                      </div>
                    </td>
                  </tr>
                </table>

                <!-- Website-Style Download Box -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:24px;border:2px solid #0a0a0a;border-radius:12px;background-color:#fafafa;">
                  <tr>
                    <td style="padding:20px;">
                      <div style="font-size:15px;font-weight:700;letter-spacing:-0.02em;color:#0a0a0a;margin-bottom:4px;">
                        Download WhisperDesk
                      </div>
                      <div style="font-size:12px;color:#525252;margin-bottom:16px;">
                        Windows 10/11 (64-bit) &amp; macOS (Apple Silicon / Intel) &middot; v1.1.5
                      </div>
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                          <td align="center" style="padding-bottom:10px;">
                            <a href="${downloadUrl}" target="_blank" rel="noopener noreferrer" style="display:block;width:100%;box-sizing:border-box;padding:13px 18px;background-color:#0a0a0a;color:#ffffff;text-decoration:none;border-radius:9px;font-size:14px;font-weight:700;text-align:center;">
                              Download Windows Installer (.exe)
                            </a>
                          </td>
                        </tr>
                        <tr>
                          <td align="center" style="padding-bottom:10px;">
                            <a href="${portableUrl}" target="_blank" rel="noopener noreferrer" style="display:block;width:100%;box-sizing:border-box;padding:11px 18px;background-color:#ffffff;color:#0a0a0a;text-decoration:none;border:1px solid #d4d4d8;border-radius:9px;font-size:13px;font-weight:600;text-align:center;">
                              Download Windows Portable (.exe)
                            </a>
                          </td>
                        </tr>
                        <tr>
                          <td align="center" style="padding-bottom:10px;">
                            <a href="${macArmUrl}" target="_blank" rel="noopener noreferrer" style="display:block;width:100%;box-sizing:border-box;padding:13px 18px;background-color:#0a0a0a;color:#ffffff;text-decoration:none;border-radius:9px;font-size:14px;font-weight:700;text-align:center;">
                              Download for macOS — Apple Silicon (.dmg)
                            </a>
                          </td>
                        </tr>
                        <tr>
                          <td align="center">
                            <a href="${macIntelUrl}" target="_blank" rel="noopener noreferrer" style="display:block;width:100%;box-sizing:border-box;padding:11px 18px;background-color:#ffffff;color:#0a0a0a;text-decoration:none;border:1px solid #d4d4d8;border-radius:9px;font-size:13px;font-weight:600;text-align:center;">
                              Download for macOS — Intel (.dmg)
                            </a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

                <!-- 3-Step Activation Guide -->
                <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:#737373;margin-bottom:12px;">
                  How to Activate
                </div>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td width="28" valign="top" style="padding-bottom:12px;">
                      <div style="width:22px;height:22px;border-radius:999px;background-color:#0a0a0a;color:#ffffff;font-size:11px;font-weight:700;line-height:22px;text-align:center;">1</div>
                    </td>
                    <td valign="top" style="padding-bottom:12px;font-size:13px;line-height:1.5;color:#262626;">
                      Install and open <strong>WhisperDesk</strong> on your Windows PC using either button above.
                    </td>
                  </tr>
                  <tr>
                    <td width="28" valign="top" style="padding-bottom:12px;">
                      <div style="width:22px;height:22px;border-radius:999px;background-color:#0a0a0a;color:#ffffff;font-size:11px;font-weight:700;line-height:22px;text-align:center;">2</div>
                    </td>
                    <td valign="top" style="padding-bottom:12px;font-size:13px;line-height:1.5;color:#262626;">
                      Click the <strong>5:00 free</strong> pill in the top bar (or open <strong>Settings &rarr; Subscription</strong>).
                    </td>
                  </tr>
                  <tr>
                    <td width="28" valign="top">
                      <div style="width:22px;height:22px;border-radius:999px;background-color:#0a0a0a;color:#ffffff;font-size:11px;font-weight:700;line-height:22px;text-align:center;">3</div>
                    </td>
                    <td valign="top" style="font-size:13px;line-height:1.5;color:#262626;">
                      Paste your license key (<code style="font-family:Consolas,monospace;background:#f4f4f5;padding:2px 5px;border-radius:4px;">${record.key}</code>) and click <strong>Activate</strong>.
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="padding:18px 28px;border-top:1px solid #e5e5e5;background-color:#fafafa;font-size:12px;color:#737373;line-height:1.6;">
                Keep this email for your records. Need help or want to manage your setup?<br />
                Visit <a href="${siteUrl}" target="_blank" rel="noopener noreferrer" style="color:#0a0a0a;font-weight:600;text-decoration:underline;">${siteUrl}</a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const plainText = [
    `WhisperDesk Pro License`,
    ``,
    `Thank you for upgrading to ${record.planName}.`,
    `Your License Key: ${record.key}`,
    `Valid Until: ${expDate} (up to ${MAX_DEVICES_PER_LICENSE} Windows PCs)`,
    ``,
    `Download WhisperDesk for Windows:`,
    `- Windows Installer (.exe): ${downloadUrl}`,
    `- Portable Version (.exe): ${portableUrl}`,
    ``,
    `How to activate:`,
    `1. Open WhisperDesk on Windows.`,
    `2. Click the "5:00 free" pill in the top bar (or Settings -> Subscription).`,
    `3. Paste ${record.key} and click Activate.`,
    ``,
    `Website: ${siteUrl}`,
  ].join('\n');

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [toEmail],
        subject: `Your WhisperDesk Pro License Key (${record.planName})`,
        html,
        text: plainText,
      }),
    });
    const text = await res.text();
    if (!res.ok) {
      console.error(JSON.stringify({ event: 'resend_email_failed', status: res.status, text }));
      return { ok: false, error: text };
    }
    let parsedId: string | undefined;
    try {
      parsedId = (JSON.parse(text) as { id?: string }).id;
    } catch {
      // ignore
    }
    console.log(JSON.stringify({ event: 'license_email_sent', email: toEmail, id: parsedId }));
    return { ok: true, id: parsedId };
  } catch (err) {
    console.error(JSON.stringify({ event: 'resend_email_error', err: String(err) }));
    return { ok: false, error: String(err) };
  }
}

function normalizeReferralCode(raw: string | undefined | null): string {
  return (raw || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
}

function generateReferralCode(email: string): string {
  const local = email
    .split('@')[0]
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 4; i++) suffix += alphabet[bytes[i] % alphabet.length];
  return `${local || 'WD'}${suffix}`;
}

function roundUsd(n: number): number {
  return Math.round(n * 100) / 100;
}

async function hashClientIp(request: Request): Promise<string | null> {
  const ip =
    (request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || '')
      .split(',')[0]
      .trim();
  if (!ip) return null;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`wd-ip:${ip}`));
  return [...new Uint8Array(buf)]
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function recordReferralCommission(
  env: Env,
  reference: string,
  customerEmail: string,
  plan: PlanConfig,
  incomingCode?: string
): Promise<string | undefined> {
  const cleanCustomerEmail = (customerEmail || '').trim().toLowerCase();
  if (!cleanCustomerEmail) return undefined;

  // Idempotency guard so verify + webhook never double-credit
  const saleGuardKey = `affsale:${reference}`;
  const alreadyCredited = await env.WHISPERDESK_KV.get(saleGuardKey);
  if (alreadyCredited) return alreadyCredited;

  // 1. Check permanent lifetime attribution first ("30% forever")
  const custRefKey = `custref:${cleanCustomerEmail}`;
  let attributedCode = normalizeReferralCode(await env.WHISPERDESK_KV.get(custRefKey));
  let isNewReferredCustomer = false;

  if (!attributedCode) {
    const candidate = normalizeReferralCode(incomingCode);
    if (candidate) {
      const aff = await env.WHISPERDESK_KV.get<AffiliateRecord>(`aff:${candidate}`, 'json');
      if (aff && aff.email.toLowerCase() !== cleanCustomerEmail) {
        attributedCode = aff.code;
        isNewReferredCustomer = true;
        await env.WHISPERDESK_KV.put(custRefKey, attributedCode);
      }
    }
  }

  if (!attributedCode) return undefined;

  const affiliate = await env.WHISPERDESK_KV.get<AffiliateRecord>(`aff:${attributedCode}`, 'json');
  if (!affiliate || affiliate.email.toLowerCase() === cleanCustomerEmail) return undefined;

  const commission = roundUsd(plan.usdPrice * (affiliate.commissionRate || REFERRAL_COMMISSION_RATE));
  affiliate.salesCount = (affiliate.salesCount || 0) + 1;
  if (isNewReferredCustomer) {
    affiliate.referrals = (affiliate.referrals || 0) + 1;
  }
  affiliate.totalSalesUsd = roundUsd((affiliate.totalSalesUsd || 0) + plan.usdPrice);
  affiliate.earnedUsd = roundUsd((affiliate.earnedUsd || 0) + commission);

  await Promise.all([
    env.WHISPERDESK_KV.put(`aff:${attributedCode}`, JSON.stringify(affiliate)),
    env.WHISPERDESK_KV.put(saleGuardKey, attributedCode),
  ]);

  return attributedCode;
}

async function provisionLicenseFromPaystack(
  env: Env,
  reference: string,
  email: string,
  planId: PlanId,
  referralCode?: string
): Promise<LicenseRecord> {
  const refKey = `ref:${reference}`;
  const existingKey = await env.WHISPERDESK_KV.get(refKey);
  if (existingKey) {
    const existing = await env.WHISPERDESK_KV.get<LicenseRecord>(`lic:${existingKey}`, 'json');
    if (existing) return existing;
  }

  const plan = PLANS[planId] || PLANS['1m'];
  const attributedCode = await recordReferralCommission(env, reference, email, plan, referralCode);
  const now = new Date();
  const expires = new Date(now.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
  const licenseKey = generateLicenseKey();

  const record: LicenseRecord = {
    key: licenseKey,
    email,
    plan: plan.id,
    planName: plan.name,
    reference,
    ...(attributedCode ? { referralCode: attributedCode } : {}),
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    devices: [],
  };

  await env.WHISPERDESK_KV.put(`lic:${licenseKey}`, JSON.stringify(record));
  await env.WHISPERDESK_KV.put(refKey, licenseKey);
  await sendLicenseEmail(env, record);
  return record;
}

async function getEntitlement(
  env: Env,
  deviceId: string,
  licenseKey: string
): Promise<Entitlement> {
  const freeTotal = Math.max(60, Number(env.FREE_DAILY_SECONDS || '300'));

  if (licenseKey) {
    const cleanKey = licenseKey.trim().toUpperCase();
    const record = await env.WHISPERDESK_KV.get<LicenseRecord>(`lic:${cleanKey}`, 'json');
    if (record && new Date(record.expiresAt).getTime() > Date.now()) {
      const bound = !deviceId || record.devices.includes(deviceId) || record.devices.length < MAX_DEVICES_PER_LICENSE;
      if (bound) {
        if (deviceId && !record.devices.includes(deviceId)) {
          record.devices.push(deviceId);
          await env.WHISPERDESK_KV.put(`lic:${cleanKey}`, JSON.stringify(record));
        }
        return {
          tier: 'pro',
          plan: record.plan,
          planName: record.planName,
          expiresAt: record.expiresAt,
          freeSecondsTotal: freeTotal,
          freeSecondsUsed: 0,
          freeSecondsRemaining: freeTotal,
          allowed: true,
        };
      }
    }
  }

  const usageKey = `usage:${deviceId || 'anon'}:${todayUtcKey()}`;
  const usedRaw = await env.WHISPERDESK_KV.get(usageKey);
  const used = Math.max(0, Number(usedRaw || '0'));
  const remaining = Math.max(0, freeTotal - used);

  return {
    tier: 'free',
    plan: 'free',
    planName: 'Free Daily (5 min/day)',
    expiresAt: null,
    freeSecondsTotal: freeTotal,
    freeSecondsUsed: used,
    freeSecondsRemaining: remaining,
    allowed: remaining > 0,
  };
}

interface UserAnalyticsRecord {
  deviceId: string;
  firstSeen: string;
  lastSeen: string;
  appVersion: string;
  platform: string;
  tier: 'free' | 'pro';
  preset?: string;
  pings: number;
}

interface UserAnalyticsMeta {
  lastSeen: string;
  firstSeen: string;
  tier: 'free' | 'pro';
  appVersion: string;
}

interface WebDayRecord {
  views: number;
  downloads: number;
}

function utcDateOffset(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

async function listAllKeys<T = unknown>(
  kv: KVNamespace,
  prefix: string
): Promise<KVNamespaceListKey<T, string>[]> {
  const all: KVNamespaceListKey<T, string>[] = [];
  let cursor: string | undefined;
  while (true) {
    const page = await kv.list<T>({ prefix, cursor });
    all.push(...page.keys);
    if (page.list_complete) break;
    cursor = page.cursor;
  }
  return all;
}

async function trackDeviceActivity(
  env: Env,
  info: {
    deviceId: string;
    tier: 'free' | 'pro';
    appVersion?: string;
    platform?: string;
    preset?: string;
  }
): Promise<void> {
  const dev = (info.deviceId || '').trim();
  if (!dev || dev.startsWith('smoke-test')) return;

  const nowIso = new Date().toISOString();
  const userKey = `user:${dev}`;
  const existing = await env.WHISPERDESK_KV.get<UserAnalyticsRecord>(userKey, 'json');

  const record: UserAnalyticsRecord = {
    deviceId: dev,
    firstSeen: existing?.firstSeen || nowIso,
    lastSeen: nowIso,
    appVersion: (info.appVersion || existing?.appVersion || 'unknown').trim(),
    platform: (info.platform || existing?.platform || 'win32').trim(),
    tier: info.tier,
    preset: info.preset || existing?.preset,
    pings: (existing?.pings || 0) + 1,
  };

  const metadata: UserAnalyticsMeta = {
    lastSeen: record.lastSeen,
    firstSeen: record.firstSeen,
    tier: record.tier,
    appVersion: record.appVersion,
  };

  await Promise.all([
    env.WHISPERDESK_KV.put(userKey, JSON.stringify(record), { metadata }),
    env.WHISPERDESK_KV.put(`dau:${todayUtcKey()}:${dev}`, '1', {
      expirationTtl: 60 * 60 * 24 * 35,
    }),
  ]);
}

async function trackWebEvent(env: Env, event: 'page_view' | 'download_click'): Promise<void> {
  const dayKey = `webday:${todayUtcKey()}`;
  const existing = (await env.WHISPERDESK_KV.get<WebDayRecord>(dayKey, 'json')) || {
    views: 0,
    downloads: 0,
  };
  const next: WebDayRecord = {
    views: existing.views + (event === 'page_view' ? 1 : 0),
    downloads: existing.downloads + (event === 'download_click' ? 1 : 0),
  };
  await env.WHISPERDESK_KV.put(dayKey, JSON.stringify(next), {
    expirationTtl: 60 * 60 * 24 * 90,
  });
}

async function addFreeUsage(env: Env, deviceId: string, deltaSec: number): Promise<number> {
  const usageKey = `usage:${deviceId || 'anon'}:${todayUtcKey()}`;
  const usedRaw = await env.WHISPERDESK_KV.get(usageKey);
  const next = Math.max(0, Number(usedRaw || '0')) + Math.max(0, Math.min(60, Math.round(deltaSec)));
  await env.WHISPERDESK_KV.put(usageKey, String(next), { expirationTtl: 172800 });
  return next;
}

function formatRecentTranscript(
  transcript: Array<{ timestamp: string; speaker: string; text: string }>,
  limit = 16
): string {
  if (!Array.isArray(transcript) || transcript.length === 0) return '(No transcript captured yet.)';
  return transcript
    .slice(-limit)
    .map((t) => `[${t.timestamp}] ${t.speaker}: ${t.text}`)
    .join('\n');
}

async function callGeminiGenerate(
  apiKey: string,
  model: string,
  body: Record<string, unknown>
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(data.error?.message || `Gemini API error (${res.status})`);
  }
  return (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
}

async function proxyGeminiStream(
  apiKey: string,
  model: string,
  body: Record<string, unknown>
): Promise<Response> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
  const upstream = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!upstream.ok || !upstream.body) {
    const errText = await upstream.text();
    return json({ error: errText || `Gemini stream error (${upstream.status})` }, upstream.status);
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      ...CORS_HEADERS,
    },
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const deviceId = (request.headers.get('X-Device-Id') || '').trim();
    const licenseKey = (request.headers.get('X-License-Key') || '').trim();

    try {
      // 1. Health check
      if (url.pathname === '/api/health') {
        return json({ ok: true, service: 'whisperdesk-api' });
      }

      // 1b. Desktop app user analytics ping
      if (url.pathname === '/api/analytics/ping' && request.method === 'POST') {
        let body: { appVersion?: string; platform?: string; preset?: string } = {};
        try {
          body = (await request.json()) as { appVersion?: string; platform?: string; preset?: string };
        } catch {
          // optional JSON body
        }
        if (deviceId) {
          const entitlement = await getEntitlement(env, deviceId, licenseKey);
          ctx.waitUntil(
            trackDeviceActivity(env, {
              deviceId,
              tier: entitlement.tier,
              appVersion: body.appVersion,
              platform: body.platform,
              preset: body.preset,
            })
          );
        }
        return json({ ok: true });
      }

      // 1c. Website visit / download click tracking
      if (url.pathname === '/api/analytics/web' && request.method === 'POST') {
        let body: { event?: string } = {};
        try {
          body = (await request.json()) as { event?: string };
        } catch {
          // ignore
        }
        if (body.event === 'page_view' || body.event === 'download_click') {
          ctx.waitUntil(trackWebEvent(env, body.event));
        }
        return json({ ok: true });
      }

      // 1d. Admin analytics dashboard endpoint
      if (url.pathname === '/api/admin/analytics' && request.method === 'GET') {
        const providedKey = (request.headers.get('X-Admin-Key') || '').trim();
        if (!env.ADMIN_ANALYTICS_KEY || providedKey !== env.ADMIN_ANALYTICS_KEY) {
          return json({ error: 'Unauthorized' }, 401);
        }

        const nowMs = Date.now();
        const onlineCutoff = nowMs - 10 * 60 * 1000;
        const wauCutoff = nowMs - 7 * 24 * 60 * 60 * 1000;

        const [userKeys, licKeys, affKeys] = await Promise.all([
          listAllKeys<UserAnalyticsMeta>(env.WHISPERDESK_KV, 'user:'),
          listAllKeys(env.WHISPERDESK_KV, 'lic:'),
          listAllKeys(env.WHISPERDESK_KV, 'aff:'),
        ]);

        let onlineNow = 0;
        let activeLast7Days = 0;
        let proUsersCount = 0;
        const versionBreakdown: Record<string, number> = {};

        const usersList = userKeys.map((k) => {
          const dev = k.name.slice(5);
          const meta = k.metadata;
          const lastSeenMs = meta?.lastSeen ? Date.parse(meta.lastSeen) : 0;
          if (lastSeenMs >= onlineCutoff) onlineNow++;
          if (lastSeenMs >= wauCutoff) activeLast7Days++;
          if (meta?.tier === 'pro') proUsersCount++;
          const ver = meta?.appVersion || 'unknown';
          versionBreakdown[ver] = (versionBreakdown[ver] || 0) + 1;
          return {
            deviceId: dev.length > 8 ? `${dev.slice(0, 8)}…` : dev,
            tier: meta?.tier || 'free',
            appVersion: ver,
            firstSeen: meta?.firstSeen || '',
            lastSeen: meta?.lastSeen || '',
            lastSeenMs,
          };
        });

        usersList.sort((a, b) => b.lastSeenMs - a.lastSeenMs);
        const recentUsers = usersList.slice(0, 25).map(({ lastSeenMs: _m, ...rest }) => rest);

        // Fetch licenses (up to 100 most recent for full metrics)
        const licenseRecords = (
          await Promise.all(
            licKeys.slice(0, 100).map((k) => env.WHISPERDESK_KV.get<LicenseRecord>(k.name, 'json'))
          )
        ).filter((r): r is LicenseRecord => Boolean(r));

        let activeProLicenses = 0;
        let estimatedRevenueUsd = 0;
        const planBreakdown: Record<string, number> = { '1m': 0, '6m': 0, '1y': 0 };

        for (const lic of licenseRecords) {
          const isActive = Date.parse(lic.expiresAt) > nowMs;
          if (isActive) activeProLicenses++;
          planBreakdown[lic.plan] = (planBreakdown[lic.plan] || 0) + 1;
          if (!lic.reference?.startsWith('manual-test')) {
            estimatedRevenueUsd += PLANS[lic.plan]?.usdPrice || 0;
          }
        }

        licenseRecords.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        const recentLicenses = licenseRecords.slice(0, 25).map((l) => ({
          keyMask: `${l.key.slice(0, 7)}…${l.key.slice(-4)}`,
          email: l.email,
          planName: l.planName,
          devices: l.devices?.length || 0,
          createdAt: l.createdAt,
          expiresAt: l.expiresAt,
          active: Date.parse(l.expiresAt) > nowMs,
        }));

        // Last 14 days DAU + Website views & downloads
        const days = Array.from({ length: 14 }, (_, idx) => utcDateOffset(13 - idx));
        const dailyTrend = await Promise.all(
          days.map(async (date) => {
            const [dauKeys, webRec] = await Promise.all([
              listAllKeys(env.WHISPERDESK_KV, `dau:${date}:`),
              env.WHISPERDESK_KV.get<WebDayRecord>(`webday:${date}`, 'json'),
            ]);
            return {
              date,
              dau: dauKeys.length,
              webViews: webRec?.views || 0,
              downloads: webRec?.downloads || 0,
            };
          })
        );

        const activeToday = dailyTrend[dailyTrend.length - 1]?.dau || 0;
        const totalWebViews14d = dailyTrend.reduce((acc, d) => acc + d.webViews, 0);
        const totalDownloads14d = dailyTrend.reduce((acc, d) => acc + d.downloads, 0);

        // Fetch referral partners (up to 100)
        const affiliateRecords = (
          await Promise.all(
            affKeys.slice(0, 100).map((k) => env.WHISPERDESK_KV.get<AffiliateRecord>(k.name, 'json'))
          )
        ).filter((r): r is AffiliateRecord => Boolean(r));
        affiliateRecords.sort((a, b) => (b.earnedUsd || 0) - (a.earnedUsd || 0) || Date.parse(b.createdAt) - Date.parse(a.createdAt));

        let totalCommissionUsd = 0;
        let totalPendingPayoutUsd = 0;
        const affiliates = affiliateRecords.map((a) => {
          const earned = roundUsd(a.earnedUsd || 0);
          const paid = roundUsd(a.paidUsd || 0);
          const pending = roundUsd(Math.max(0, earned - paid));
          totalCommissionUsd = roundUsd(totalCommissionUsd + earned);
          totalPendingPayoutUsd = roundUsd(totalPendingPayoutUsd + pending);
          return {
            code: a.code,
            email: a.email,
            payoutMethod: a.payoutMethod || '',
            clicks: a.clicks || 0,
            referrals: a.referrals || 0,
            salesCount: a.salesCount || 0,
            totalSalesUsd: roundUsd(a.totalSalesUsd || 0),
            earnedUsd: earned,
            paidUsd: paid,
            pendingUsd: pending,
            createdAt: a.createdAt,
          };
        });

        return json({
          generatedAt: new Date().toISOString(),
          summary: {
            totalUsers: userKeys.length,
            onlineNow,
            activeToday,
            activeLast7Days,
            proUsersCount,
            totalLicenses: licKeys.length,
            activeProLicenses,
            estimatedRevenueUsd,
            totalWebViews14d,
            totalDownloads14d,
            totalAffiliates: affKeys.length,
            totalCommissionUsd,
            totalPendingPayoutUsd,
          },
          planBreakdown,
          versionBreakdown,
          dailyTrend,
          recentUsers,
          recentLicenses,
          affiliates,
        });
      }

      // 1e. Admin: mark referral payout as paid
      if (url.pathname === '/api/admin/referrals/payout' && request.method === 'POST') {
        const providedKey = (request.headers.get('X-Admin-Key') || '').trim();
        if (!env.ADMIN_ANALYTICS_KEY || providedKey !== env.ADMIN_ANALYTICS_KEY) {
          return json({ error: 'Unauthorized' }, 401);
        }
        const body = (await request.json()) as { code?: string; amountUsd?: number };
        const code = normalizeReferralCode(body.code);
        if (!code) return json({ error: 'Referral code is required.' }, 400);
        const affiliate = await env.WHISPERDESK_KV.get<AffiliateRecord>(`aff:${code}`, 'json');
        if (!affiliate) return json({ error: 'Affiliate not found.' }, 404);
        const pending = roundUsd(Math.max(0, (affiliate.earnedUsd || 0) - (affiliate.paidUsd || 0)));
        const delta =
          typeof body.amountUsd === 'number' && body.amountUsd > 0
            ? roundUsd(Math.min(pending, body.amountUsd))
            : pending;
        affiliate.paidUsd = roundUsd((affiliate.paidUsd || 0) + delta);
        await env.WHISPERDESK_KV.put(`aff:${code}`, JSON.stringify(affiliate));
        return json({
          ok: true,
          code: affiliate.code,
          paidUsd: affiliate.paidUsd,
          pendingUsd: roundUsd(Math.max(0, (affiliate.earnedUsd || 0) - affiliate.paidUsd)),
        });
      }

      // 1f. Referrals: join / fetch affiliate link (30% forever, paid in USDT BEP-20 every 2 weeks)
      if (url.pathname === '/api/referrals/join' && request.method === 'POST') {
        const body = (await request.json()) as { email?: string; payoutMethod?: string };
        const email = (body.email || '').trim().toLowerCase();
        const payoutMethod = (body.payoutMethod || '').trim().slice(0, 120);
        if (!email || !email.includes('@')) {
          return json({ error: 'Please enter a valid email address.' }, 400);
        }
        if (payoutMethod && !/^0x[a-fA-F0-9]{40}$/.test(payoutMethod)) {
          return json(
            { error: 'Please enter a valid USDT (BEP-20) wallet address starting with 0x (42 characters).' },
            400
          );
        }

        const siteUrl = (env.PUBLIC_SITE_URL || 'https://whisperdesk.pages.dev').replace(/\/+$/, '');
        const emailIndexKey = `affemail:${email}`;
        const existingCode = await env.WHISPERDESK_KV.get(emailIndexKey);

        if (existingCode) {
          const existing = await env.WHISPERDESK_KV.get<AffiliateRecord>(`aff:${existingCode}`, 'json');
          if (existing) {
            if (payoutMethod && payoutMethod !== existing.payoutMethod) {
              existing.payoutMethod = payoutMethod;
              await env.WHISPERDESK_KV.put(`aff:${existingCode}`, JSON.stringify(existing));
            }
            return json({
              ok: true,
              referralUrl: `${siteUrl}/?ref=${existing.code}`,
              affiliate: {
                ...existing,
                pendingUsd: roundUsd(Math.max(0, (existing.earnedUsd || 0) - (existing.paidUsd || 0))),
              },
            });
          }
        }

        let code = generateReferralCode(email);
        for (let tries = 0; tries < 5; tries++) {
          const collision = await env.WHISPERDESK_KV.get(`aff:${code}`);
          if (!collision) break;
          code = generateReferralCode(email);
        }

        const record: AffiliateRecord = {
          code,
          email,
          payoutMethod,
          commissionRate: REFERRAL_COMMISSION_RATE,
          clicks: 0,
          referrals: 0,
          salesCount: 0,
          totalSalesUsd: 0,
          earnedUsd: 0,
          paidUsd: 0,
          createdAt: new Date().toISOString(),
        };

        await Promise.all([
          env.WHISPERDESK_KV.put(`aff:${code}`, JSON.stringify(record)),
          env.WHISPERDESK_KV.put(emailIndexKey, code),
        ]);

        return json({
          ok: true,
          referralUrl: `${siteUrl}/?ref=${code}`,
          affiliate: { ...record, pendingUsd: 0 },
        });
      }

      // 1g. Referrals: lookup stats by code or email
      if (url.pathname === '/api/referrals/stats' && request.method === 'GET') {
        const siteUrl = (env.PUBLIC_SITE_URL || 'https://whisperdesk.pages.dev').replace(/\/+$/, '');
        let code = normalizeReferralCode(url.searchParams.get('code'));
        const email = (url.searchParams.get('email') || '').trim().toLowerCase();
        if (!code && email) {
          code = normalizeReferralCode(await env.WHISPERDESK_KV.get(`affemail:${email}`));
        }
        if (!code) return json({ error: 'Provide a referral code or email.' }, 400);

        const affiliate = await env.WHISPERDESK_KV.get<AffiliateRecord>(`aff:${code}`, 'json');
        if (!affiliate) return json({ error: 'Referral account not found.' }, 404);

        return json({
          ok: true,
          referralUrl: `${siteUrl}/?ref=${affiliate.code}`,
          affiliate: {
            code: affiliate.code,
            commissionRate: affiliate.commissionRate || REFERRAL_COMMISSION_RATE,
            clicks: affiliate.clicks || 0,
            referrals: affiliate.referrals || 0,
            salesCount: affiliate.salesCount || 0,
            totalSalesUsd: roundUsd(affiliate.totalSalesUsd || 0),
            earnedUsd: roundUsd(affiliate.earnedUsd || 0),
            paidUsd: roundUsd(affiliate.paidUsd || 0),
            pendingUsd: roundUsd(Math.max(0, (affiliate.earnedUsd || 0) - (affiliate.paidUsd || 0))),
          },
        });
      }

      // 1h. Referrals: track link click
      if (url.pathname === '/api/referrals/click' && request.method === 'POST') {
        let body: { code?: string } = {};
        try {
          body = (await request.json()) as { code?: string };
        } catch {
          // ignore
        }
        const code = normalizeReferralCode(body.code);
        if (code) {
          const affiliate = await env.WHISPERDESK_KV.get<AffiliateRecord>(`aff:${code}`, 'json');
          if (affiliate) {
            affiliate.clicks = (affiliate.clicks || 0) + 1;
            const ipHash = await hashClientIp(request);
            const writes: Promise<unknown>[] = [
              env.WHISPERDESK_KV.put(`aff:${code}`, JSON.stringify(affiliate)),
            ];
            if (ipHash) {
              writes.push(
                env.WHISPERDESK_KV.put(`ipref:${ipHash}`, affiliate.code, {
                  expirationTtl: 60 * 60 * 24 * 30,
                })
              );
            }
            ctx.waitUntil(Promise.all(writes));
            return json({ ok: true, valid: true, code: affiliate.code });
          }
        }
        return json({ ok: true, valid: false });
      }

      // 2. Entitlement check
      if (url.pathname === '/api/entitlement' && request.method === 'GET') {
        const entitlement = await getEntitlement(env, deviceId, licenseKey);
        if (deviceId) {
          ctx.waitUntil(trackDeviceActivity(env, { deviceId, tier: entitlement.tier }));
        }
        return json(entitlement);
      }

      // 3. Activate License Key
      if (url.pathname === '/api/license/activate' && request.method === 'POST') {
        const body = (await request.json()) as { licenseKey?: string; deviceId?: string };
        const cleanKey = (body.licenseKey || licenseKey).trim().toUpperCase();
        const dev = (body.deviceId || deviceId).trim();
        if (!cleanKey) return json({ ok: false, error: 'License key is required.' }, 400);

        const record = await env.WHISPERDESK_KV.get<LicenseRecord>(`lic:${cleanKey}`, 'json');
        if (!record) return json({ ok: false, error: 'Invalid license key.' }, 404);
        if (new Date(record.expiresAt).getTime() <= Date.now()) {
          return json({ ok: false, error: 'This license key has expired. Please renew.' }, 403);
        }
        if (dev && !record.devices.includes(dev)) {
          if (record.devices.length >= MAX_DEVICES_PER_LICENSE) {
            return json(
              { ok: false, error: `License already active on ${MAX_DEVICES_PER_LICENSE} devices.` },
              403
            );
          }
          record.devices.push(dev);
          await env.WHISPERDESK_KV.put(`lic:${cleanKey}`, JSON.stringify(record));
        }

        const entitlement = await getEntitlement(env, dev, cleanKey);
        return json({ ok: true, entitlement, licenseKey: cleanKey });
      }

      // 3b. Resend license email (requires valid active license key; rate-limited 1/min)
      if (url.pathname === '/api/license/resend-email' && request.method === 'POST') {
        const body = (await request.json()) as { licenseKey?: string; to?: string };
        const cleanKey = (body.licenseKey || licenseKey).trim().toUpperCase();
        if (!cleanKey) return json({ ok: false, error: 'License key is required.' }, 400);
        const record = await env.WHISPERDESK_KV.get<LicenseRecord>(`lic:${cleanKey}`, 'json');
        if (!record) return json({ ok: false, error: 'Invalid license key.' }, 404);
        const rateKey = `emailrate:${cleanKey}`;
        if (await env.WHISPERDESK_KV.get(rateKey)) {
          return json({ ok: false, error: 'Please wait 60 seconds before resending.' }, 429);
        }
        const target = body.to?.trim() || record.email;
        const result = await sendLicenseEmail(env, record, target);
        if (result.ok) {
          await env.WHISPERDESK_KV.put(rateKey, '1', { expirationTtl: 60 });
        }
        return json(result, result.ok ? 200 : 502);
      }

      // 4. Usage heartbeat (tracks 5 min/day free tier)
      if (url.pathname === '/api/usage/heartbeat' && request.method === 'POST') {
        const body = (await request.json()) as { seconds?: number };
        const entBefore = await getEntitlement(env, deviceId, licenseKey);
        if (entBefore.tier === 'pro') {
          return json(entBefore);
        }
        await addFreeUsage(env, deviceId, body.seconds ?? 15);
        const entAfter = await getEntitlement(env, deviceId, licenseKey);
        return json(entAfter);
      }

      // 5. Paystack: Initialize KES Checkout (UI shows USD $5 / $25 / $40)
      if (url.pathname === '/api/paystack/initialize' && request.method === 'POST') {
        const body = (await request.json()) as {
          email?: string;
          plan?: PlanId;
          callbackUrl?: string;
          referralCode?: string;
        };
        const email = (body.email || '').trim().toLowerCase();
        const plan = body.plan && PLANS[body.plan] ? PLANS[body.plan] : null;
        let referralCode = normalizeReferralCode(body.referralCode);
        if (!referralCode) {
          const ipHash = await hashClientIp(request);
          if (ipHash) {
            referralCode = normalizeReferralCode(await env.WHISPERDESK_KV.get(`ipref:${ipHash}`));
          }
        }
        if (!email || !email.includes('@')) {
          return json({ error: 'Valid email address is required.' }, 400);
        }
        if (!plan) {
          return json({ error: 'Invalid plan. Choose 1m, 6m, or 1y.' }, 400);
        }

        const callbackUrl = body.callbackUrl || `${env.PUBLIC_SITE_URL || 'https://whisperdesk.pages.dev'}/`;
        const amountKesSubunits = getKesSubunits(plan, env);
        const psRes = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email,
            amount: amountKesSubunits,
            currency: 'KES',
            callback_url: callbackUrl,
            metadata: {
              plan: plan.id,
              planName: plan.name,
              usdPrice: plan.usdPrice,
              product: 'WhisperDesk',
              ...(referralCode ? { referralCode } : {}),
            },
          }),
        });

        const psData = (await psRes.json()) as {
          status: boolean;
          message: string;
          data?: { authorization_url: string; reference: string };
        };
        if (!psRes.ok || !psData.status || !psData.data) {
          return json({ error: psData.message || 'Failed to initialize Paystack checkout.' }, 502);
        }

        return json({
          authorization_url: psData.data.authorization_url,
          reference: psData.data.reference,
          plan: plan.id,
        });
      }

      // 6. Paystack: Verify Payment & Return License Key
      if (url.pathname === '/api/paystack/verify' && request.method === 'GET') {
        const reference = (url.searchParams.get('reference') || '').trim();
        if (!reference) return json({ error: 'Missing reference parameter.' }, 400);

        const psRes = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
          {
            headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}` },
          }
        );
        const psData = (await psRes.json()) as {
          status: boolean;
          message: string;
          data?: {
            status: string;
            amount: number;
            currency: string;
            customer?: { email?: string };
            metadata?: { plan?: PlanId; referralCode?: string };
          };
        };

        if (!psRes.ok || !psData.status || psData.data?.status !== 'success') {
          return json({ ok: false, error: psData.message || 'Payment not verified yet.' }, 400);
        }

        const planId: PlanId =
          psData.data.metadata?.plan && PLANS[psData.data.metadata.plan]
            ? psData.data.metadata.plan
            : inferPlanFromKesAmount(psData.data.amount || 0, env);
        const email = psData.data.customer?.email || 'customer@whisperdesk.app';
        const record = await provisionLicenseFromPaystack(
          env,
          reference,
          email,
          planId,
          psData.data.metadata?.referralCode
        );

        return json({
          ok: true,
          licenseKey: record.key,
          plan: record.plan,
          planName: record.planName,
          expiresAt: record.expiresAt,
          email: record.email,
        });
      }

      // 7. Paystack Webhook (auto-provision on charge.success)
      if (url.pathname === '/api/paystack/webhook' && request.method === 'POST') {
        const rawBody = await request.text();
        const sig = request.headers.get('x-paystack-signature');
        const valid = await verifyPaystackSignature(rawBody, sig, env.PAYSTACK_SECRET_KEY);
        if (!valid) return json({ error: 'Invalid signature' }, 401);

        const event = JSON.parse(rawBody) as {
          event: string;
          data?: {
            reference?: string;
            amount?: number;
            customer?: { email?: string };
            metadata?: { plan?: PlanId; referralCode?: string };
          };
        };

        if (event.event === 'charge.success' && event.data?.reference) {
          const planId: PlanId =
            event.data.metadata?.plan && PLANS[event.data.metadata.plan]
              ? event.data.metadata.plan
              : inferPlanFromKesAmount(event.data.amount || 0, env);
          await provisionLicenseFromPaystack(
            env,
            event.data.reference,
            event.data.customer?.email || 'customer@whisperdesk.app',
            planId,
            event.data.metadata?.referralCode
          );
        }
        return json({ received: true });
      }

      // 8. Managed AI Proxy Endpoints (Strictly gated by Entitlement!)
      if (url.pathname.startsWith('/api/ai/') && request.method === 'POST') {
        const ent = await getEntitlement(env, deviceId, licenseKey);
        if (!ent.allowed) {
          return json(
            {
              error: 'FREE_LIMIT_REACHED',
              message: 'Your 5 free minutes for today are up. Upgrade to continue unlimited.',
              entitlement: ent,
            },
            402
          );
        }

        if (!env.GEMINI_API_KEY) {
          return json({ error: 'Server GEMINI_API_KEY is not configured.' }, 500);
        }

        if (url.pathname === '/api/ai/transcribe') {
          const body = (await request.json()) as { base64Audio: string; mimeType: string };
          const text = await callGeminiGenerate(env.GEMINI_API_KEY, FAST_STT_MODEL, {
            generationConfig: { temperature: 0, maxOutputTokens: 256 },
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    inlineData: {
                      data: body.base64Audio,
                      mimeType: body.mimeType || 'audio/webm',
                    },
                  },
                  {
                    text: 'Transcribe verbatim spoken words only. No timestamps, labels, or commentary. If only silence or noise, return exactly: [SILENCE]',
                  },
                ],
              },
            ],
          });
          const clean = !text || text === '[SILENCE]' || text.toLowerCase() === 'silence' ? '' : text;
          return json({ text: clean });
        }

        if (url.pathname === '/api/ai/answer') {
          const body = (await request.json()) as {
            model?: string;
            preset?: string;
            customContext?: string;
            transcript?: Array<{ timestamp: string; speaker: string; text: string }>;
            action?: 'answer' | 'followups' | 'recap' | 'custom';
            userPrompt?: string;
          };
          const systemText = [
            PRESET_INSTRUCTIONS[body.preset || 'interview'] || PRESET_INSTRUCTIONS.interview,
            body.customContext?.trim()
              ? `\nUser's Background / Custom Context:\n${body.customContext.trim()}`
              : '',
          ]
            .filter(Boolean)
            .join('\n');

          const transcriptBlock = formatRecentTranscript(body.transcript || [], 16);
          let taskPrompt =
            'Look at the latest question or topic in the live transcript and give me the best, concise response I can say right now.';
          if (body.action === 'answer' && body.userPrompt?.trim()) {
            taskPrompt = `The interviewer just asked this complete question:\n"${body.userPrompt.trim()}"\n\nGive me the best, concise, speakable response I can say right now to directly answer this exact question.`;
          } else if (body.action === 'followups') {
            taskPrompt =
              'Based on the live transcript so far, suggest 3-4 smart, high-impact follow-up questions I can ask right now.';
          } else if (body.action === 'recap') {
            taskPrompt =
              'Give me a quick 3-5 bullet recap of what has been discussed so far so I can stay on track.';
          } else if (body.action === 'custom' && body.userPrompt?.trim()) {
            taskPrompt = body.userPrompt.trim();
          }

          return proxyGeminiStream(env.GEMINI_API_KEY, body.model || DEFAULT_MODEL, {
            systemInstruction: { parts: [{ text: systemText }] },
            generationConfig: { temperature: 0.35, maxOutputTokens: 600 },
            contents: [
              {
                role: 'user',
                parts: [{ text: `Live Transcript:\n${transcriptBlock}\n\nRequest:\n${taskPrompt}` }],
              },
            ],
          });
        }

        if (url.pathname === '/api/ai/screen') {
          const body = (await request.json()) as {
            model?: string;
            preset?: string;
            customContext?: string;
            transcript?: Array<{ timestamp: string; speaker: string; text: string }>;
            base64Png: string;
            userPrompt?: string;
          };
          const systemText = [
            PRESET_INSTRUCTIONS[body.preset || 'interview'] || PRESET_INSTRUCTIONS.interview,
            body.customContext?.trim()
              ? `\nUser's Background / Custom Context:\n${body.customContext.trim()}`
              : '',
          ]
            .filter(Boolean)
            .join('\n');
          const transcriptBlock = formatRecentTranscript(body.transcript || [], 12);
          const promptText =
            body.userPrompt?.trim() ||
            'Analyze what is currently visible on my screen (slides, coding problem, document, or question). Give a concise, directly useful answer or explanation.';

          return proxyGeminiStream(env.GEMINI_API_KEY, body.model || DEFAULT_MODEL, {
            systemInstruction: { parts: [{ text: systemText }] },
            generationConfig: { temperature: 0.35, maxOutputTokens: 700 },
            contents: [
              {
                role: 'user',
                parts: [
                  { inlineData: { data: body.base64Png, mimeType: 'image/jpeg' } },
                  { text: `Recent Transcript Context:\n${transcriptBlock}\n\nTask:\n${promptText}` },
                ],
              },
            ],
          });
        }

        if (url.pathname === '/api/ai/summarize') {
          const body = (await request.json()) as {
            model?: string;
            customContext?: string;
            transcript?: Array<{ timestamp: string; speaker: string; text: string }>;
          };
          const transcriptBlock = formatRecentTranscript(body.transcript || [], 200);
          const summary = await callGeminiGenerate(env.GEMINI_API_KEY, body.model || DEFAULT_MODEL, {
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Generate clean, structured Markdown meeting notes from the following transcript.\nInclude: Executive Summary, Key Points & Decisions, Action Items (checkboxes), Open Questions.\n\n${body.customContext?.trim() ? `Background Context:\n${body.customContext.trim()}\n\n` : ''}Transcript:\n${transcriptBlock}`,
                  },
                ],
              },
            ],
          });
          return json({ summary });
        }
      }

      return json({ error: 'Not found' }, 404);
    } catch (err) {
      console.error(JSON.stringify({ event: 'worker_error', path: url.pathname, err: String(err) }));
      return json({ error: err instanceof Error ? err.message : 'Internal server error' }, 500);
    }
  },
};
