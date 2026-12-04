# WhisperDesk Managed Backend (Cloudflare Worker + Paystack)

Handles:
- **Paystack USD checkout** (`$5 / 1 mo`, `$25 / 6 mo`, `$40 / 1 yr`)
- **Automatic License Key provisioning** (`WD-XXXX-XXXX-XXXX-XXXX`) via both redirect verify and `charge.success` webhook
- **Server-side 5 min/day free tier enforcement** (per `deviceId` + UTC day)
- **Managed Gemini AI proxy** (your `GEMINI_API_KEY` stays safely on the server; users need zero API setup)

## Deploy in 4 Commands

```powershell
cd backend
npm install
npx wrangler kv namespace create WHISPERDESK_KV
```

Copy the returned KV `id` into `backend/wrangler.jsonc`, then set your two secrets and deploy:

```powershell
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put PAYSTACK_SECRET_KEY
npx wrangler deploy
```

## Paystack Dashboard Setup

1. Enable **USD** settlement on your Paystack account (or update `currency` in `src/index.ts`).
2. In Paystack Dashboard → **Settings → API Keys & Webhooks**, set Webhook URL to:
   `https://<your-worker>.workers.dev/api/paystack/webhook`
3. Copy your deployed Worker URL (`https://<your-worker>.workers.dev`) into:
   - `website/app.js` (`API_BASE`)
   - `electron/storage.ts` (`DEFAULT_BACKEND_URL`)
