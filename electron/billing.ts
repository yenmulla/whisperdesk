import { app } from 'electron';
import {
  AppSettings,
  EntitlementState,
  FREE_DAILY_SECONDS,
  loadSettings,
  MeetingSession,
  PlanId,
  saveSettings,
} from './storage';

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizeUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function getLocalEntitlement(settings: AppSettings): EntitlementState {
  const today = todayUtc();
  const used = settings.freeUsageDate === today ? Math.max(0, settings.freeUsageSeconds || 0) : 0;
  const remaining = Math.max(0, FREE_DAILY_SECONDS - used);
  const hasLocalKey = /^WD-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(
    settings.licenseKey.trim()
  );

  if (hasLocalKey && !settings.backendUrl.trim()) {
    return {
      tier: 'pro',
      plan: '1y',
      planName: 'Pro License',
      expiresAt: null,
      freeSecondsTotal: FREE_DAILY_SECONDS,
      freeSecondsUsed: 0,
      freeSecondsRemaining: FREE_DAILY_SECONDS,
      allowed: true,
    };
  }

  return {
    tier: 'free',
    plan: 'free',
    planName: 'Free Daily (5 min/day)',
    expiresAt: null,
    freeSecondsTotal: FREE_DAILY_SECONDS,
    freeSecondsUsed: used,
    freeSecondsRemaining: remaining,
    allowed: remaining > 0,
  };
}

function authHeaders(settings: AppSettings): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Device-Id': settings.deviceId,
  };
  if (settings.licenseKey.trim()) {
    headers['X-License-Key'] = settings.licenseKey.trim();
  }
  return headers;
}

export async function sendAnalyticsPing(event = 'app_open'): Promise<void> {
  const settings = loadSettings();
  const base = normalizeUrl(settings.backendUrl);
  if (!base) return;
  try {
    await fetch(`${base}/api/analytics/ping`, {
      method: 'POST',
      headers: authHeaders(settings),
      body: JSON.stringify({
        event,
        appVersion: app.getVersion(),
        platform: process.platform,
        preset: settings.preset,
      }),
    });
  } catch {
    // non-blocking telemetry
  }
}

export async function fetchEntitlement(): Promise<EntitlementState> {
  const settings = loadSettings();
  const base = normalizeUrl(settings.backendUrl);
  if (!base) {
    return getLocalEntitlement(settings);
  }
  try {
    const res = await fetch(`${base}/api/entitlement`, {
      method: 'GET',
      headers: authHeaders(settings),
    });
    if (!res.ok) return getLocalEntitlement(settings);
    const data = (await res.json()) as EntitlementState;
    return data;
  } catch {
    return getLocalEntitlement(settings);
  }
}

export async function activateLicenseKey(
  key: string
): Promise<{ ok: boolean; entitlement?: EntitlementState; error?: string }> {
  const clean = key.trim().toUpperCase();
  if (!clean) return { ok: false, error: 'Please enter a license key.' };

  const settings = loadSettings();
  const base = normalizeUrl(settings.backendUrl);
  if (!base) {
    if (!/^WD-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(clean)) {
      return { ok: false, error: 'Invalid key format. Expected WD-XXXX-XXXX-XXXX-XXXX.' };
    }
    const updated = saveSettings({ licenseKey: clean });
    return { ok: true, entitlement: getLocalEntitlement(updated) };
  }

  try {
    const res = await fetch(`${base}/api/license/activate`, {
      method: 'POST',
      headers: authHeaders(settings),
      body: JSON.stringify({ licenseKey: clean, deviceId: settings.deviceId }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      entitlement?: EntitlementState;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.entitlement) {
      return { ok: false, error: data.error || 'Could not activate license key.' };
    }
    saveSettings({ licenseKey: clean });
    return { ok: true, entitlement: data.entitlement };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error.' };
  }
}

export async function recordUsageHeartbeat(seconds: number): Promise<EntitlementState> {
  const settings = loadSettings();
  const base = normalizeUrl(settings.backendUrl);
  const delta = Math.max(1, Math.min(60, Math.round(seconds)));

  if (!base) {
    const today = todayUtc();
    const prevUsed = settings.freeUsageDate === today ? settings.freeUsageSeconds || 0 : 0;
    const updated = saveSettings({
      freeUsageDate: today,
      freeUsageSeconds: prevUsed + delta,
    });
    return getLocalEntitlement(updated);
  }

  try {
    const res = await fetch(`${base}/api/usage/heartbeat`, {
      method: 'POST',
      headers: authHeaders(settings),
      body: JSON.stringify({ seconds: delta }),
    });
    if (!res.ok) return getLocalEntitlement(settings);
    return (await res.json()) as EntitlementState;
  } catch {
    return getLocalEntitlement(settings);
  }
}

export async function startPaystackCheckout(
  email: string,
  plan: PlanId,
  referralCode?: string
): Promise<{ ok: boolean; authorizationUrl?: string; reference?: string; error?: string }> {
  const settings = loadSettings();
  const base = normalizeUrl(settings.backendUrl);
  if (!base) {
    return {
      ok: false,
      error: 'Managed backend URL is not configured yet. Set it in Settings → Subscription.',
    };
  }
  const cleanRef = (referralCode || '').trim().toUpperCase();
  try {
    const res = await fetch(`${base}/api/paystack/initialize`, {
      method: 'POST',
      headers: authHeaders(settings),
      body: JSON.stringify({
        email: email.trim(),
        plan,
        ...(cleanRef ? { referralCode: cleanRef } : {}),
      }),
    });
    const data = (await res.json()) as {
      authorization_url?: string;
      reference?: string;
      error?: string;
    };
    if (!res.ok || !data.authorization_url) {
      return { ok: false, error: data.error || 'Failed to start Paystack checkout.' };
    }
    return {
      ok: true,
      authorizationUrl: data.authorization_url,
      reference: data.reference,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Checkout request failed.' };
  }
}

async function readGeminiSseStream(
  res: Response,
  onChunk: (chunkText: string) => void
): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = (parsed.candidates?.[0]?.content?.parts || [])
          .map((p) => p.text || '')
          .join('');
        if (text) {
          accumulated += text;
          onChunk(text);
        }
      } catch {
        // ignore partial JSON frames
      }
    }
  }
  return accumulated;
}

export async function proxyTranscribe(base64Audio: string, mimeType: string): Promise<string> {
  const settings = loadSettings();
  const base = normalizeUrl(settings.backendUrl);
  const res = await fetch(`${base}/api/ai/transcribe`, {
    method: 'POST',
    headers: authHeaders(settings),
    body: JSON.stringify({ base64Audio, mimeType }),
  });
  const data = (await res.json()) as { text?: string; error?: string; message?: string };
  if (res.status === 402 || data.error === 'FREE_LIMIT_REACHED') {
    throw new Error('FREE_LIMIT_REACHED');
  }
  if (!res.ok) {
    throw new Error(data.message || data.error || `Proxy transcribe failed (${res.status})`);
  }
  return data.text || '';
}

export async function proxyStreamAnswer(
  payload: {
    action: 'answer' | 'followups' | 'recap' | 'custom';
    userPrompt?: string;
    transcript: MeetingSession['transcript'];
    customContext?: string;
    preset?: AppSettings['preset'];
  },
  onChunk: (chunkText: string) => void
): Promise<string> {
  const settings = loadSettings();
  const base = normalizeUrl(settings.backendUrl);
  const res = await fetch(`${base}/api/ai/answer`, {
    method: 'POST',
    headers: authHeaders(settings),
    body: JSON.stringify({
      model: settings.model,
      preset: payload.preset || settings.preset,
      customContext: payload.customContext ?? settings.customContext,
      transcript: payload.transcript,
      action: payload.action,
      userPrompt: payload.userPrompt,
    }),
  });
  if (res.status === 402) throw new Error('FREE_LIMIT_REACHED');
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Proxy answer failed (${res.status})`);
  }
  return readGeminiSseStream(res, onChunk);
}

export async function proxyStreamScreen(
  payload: {
    base64Png: string;
    userPrompt?: string;
    transcript: MeetingSession['transcript'];
    customContext?: string;
    preset?: AppSettings['preset'];
  },
  onChunk: (chunkText: string) => void
): Promise<string> {
  const settings = loadSettings();
  const base = normalizeUrl(settings.backendUrl);
  const res = await fetch(`${base}/api/ai/screen`, {
    method: 'POST',
    headers: authHeaders(settings),
    body: JSON.stringify({
      model: settings.model,
      preset: payload.preset || settings.preset,
      customContext: payload.customContext ?? settings.customContext,
      transcript: payload.transcript,
      base64Png: payload.base64Png,
      userPrompt: payload.userPrompt,
    }),
  });
  if (res.status === 402) throw new Error('FREE_LIMIT_REACHED');
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Proxy screen analysis failed (${res.status})`);
  }
  return readGeminiSseStream(res, onChunk);
}

export async function proxySummarize(payload: {
  transcript: MeetingSession['transcript'];
  customContext?: string;
}): Promise<string> {
  const settings = loadSettings();
  const base = normalizeUrl(settings.backendUrl);
  const res = await fetch(`${base}/api/ai/summarize`, {
    method: 'POST',
    headers: authHeaders(settings),
    body: JSON.stringify({
      model: settings.model,
      transcript: payload.transcript,
      customContext: payload.customContext ?? settings.customContext,
    }),
  });
  const data = (await res.json()) as { summary?: string; error?: string; message?: string };
  if (res.status === 402 || data.error === 'FREE_LIMIT_REACHED') {
    throw new Error('FREE_LIMIT_REACHED');
  }
  if (!res.ok) {
    throw new Error(data.message || data.error || `Proxy summarize failed (${res.status})`);
  }
  return data.summary || '';
}
