# Architecture

VoiceHub is two services that share one database's worth of state through the control plane.

```
                 ┌──────────────────────────── voicehub-web (Vercel) ────────────────────────────┐
 Browser ───────▶│ Landing page (public/landing)   Dashboard (/dashboard)   Docs, legal (/docs…) │
 Website widget ▶│ /api/widget/*  ──┐                                                          │
 Meta WhatsApp ─▶│ /api/whatsapp/webhook ─┤  text chat engine ─▶ Groq / OpenAI                 │
 PayFast ITN ───▶│ /api/billing/payfast/itn                                                    │
 GitHub cron ───▶│ /api/campaigns/dial-tick ─▶ Twilio REST (outbound calls)                    │
                 │ /api/voicehub/v1/* ◀──── signed (HMAC) ────┐                                 │
                 └──────────────┬──────────────────────────────┼─────────────────────────────────┘
                                │ Prisma                        │
                         Supabase Postgres                      │
                       (eu-west-1, pgvector)                    │
                                                                │
 Phone call ─▶ Twilio ─▶ voicehub-runtime (Render, Frankfurt) ──┘
                         Deepgram (speech→text) ─▶ Groq/OpenAI (reply) ─▶ Cartesia (text→speech)
```

## voicehub-web (control plane)

Next.js 14 App Router on Vercel, root directory `voicehub-web`.

| Area | Where |
|---|---|
| Marketing page | `public/landing/index.html` (static, served at `/` by a rewrite in `next.config.mjs`) |
| Auth | NextAuth credentials (`src/lib/auth.ts`); sign-in, sign-up, invite, forgot and reset pages in `src/app/(auth)` |
| Dashboard | `src/app/dashboard/*`; every page calls `getWorkspace()` (`src/lib/workspace.ts`), which checks membership and role in the database on each request |
| Public docs and legal | `src/app/(site)` — help centre content lives in `src/app/(site)/docs/content.tsx` |
| Text channels | `src/lib/inboundText.ts` → `src/lib/textChatEngine.ts`; hands the thread to a person if the AI can't reply |
| Tools | `src/lib/toolDispatch.ts` (built-in, static, webhook); webhooks signed in `src/lib/toolWebhook.ts` |
| Billing | PayFast checkout and ITN in `src/lib/payfast.ts`, `src/app/api/billing/*` |
| Integrations status | `src/lib/integrations.ts` (presence of keys only), shown on `/dashboard/settings/setup` |
| Health | `GET /api/health` (app + database) |

### Multi-tenancy

Every row that belongs to a business carries `accountId`, and every query filters on it. A user belongs to accounts through `AccountUser` with a role: `OWNER > ADMIN > AGENT_MANAGER > VIEWER` (`src/lib/rbac.ts`). Deleting an `Account` cascades to everything it owns.

### Signed links (no extra tables)

Invite and password-reset links are HMAC-signed, expiring tokens (`src/lib/signedLinks.ts`, signed with `NEXTAUTH_SECRET`). A reset token carries a fingerprint of the current password hash, so it stops working once used.

## voicehub-runtime (live calls)

Node.js service on Render (`render.yaml`). Twilio streams call audio over a WebSocket; the runtime transcribes it with Deepgram, asks the control plane which agent owns the number (`/api/voicehub/v1/agents/resolve`), writes replies with Groq or OpenAI, speaks them with Cartesia, and posts call events back (`/api/voicehub/v1/calls/events`). Both directions are signed with `RUNTIME_API_SECRET` / `CONTROL_PLANE_API_SECRET` (`X-VoiceHub-Signature`). Health: `GET /healthz`.

## Scheduled work

`.github/workflows/dial-tick.yml` calls `/api/campaigns/dial-tick` every 5 minutes (Vercel Hobby crons only run daily). It skips when Twilio or the runtime aren't configured, so leads never burn attempts on a half-set-up deployment.
