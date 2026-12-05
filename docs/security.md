# Security

## Accounts and access

- Passwords are hashed with bcrypt. Sign-in attempts are rate-limited per email.
- Sessions are signed JWTs (NextAuth). Memberships and roles are re-read from the database on every session load, so removing someone or changing their role takes effect on their next request.
- Roles: Owner > Admin > Agent manager > Viewer. Only an owner can grant or change owner access; a workspace always keeps at least one owner; nobody can change their own role.
- Invite links (7 days) and reset links (2 hours, single use) are HMAC-signed tokens; reset links die once the password changes. Reset requests are rate-limited and answer identically whether or not the email exists.

## Tenant isolation

Every query is scoped by `accountId`. Pages and server actions get the account from `getWorkspace()`, which verifies membership in the database.

## Inbound requests

| Source | Check |
|---|---|
| Voice runtime → app | `X-VoiceHub-Signature`, HMAC-SHA256 with `RUNTIME_API_SECRET`, constant-time compare |
| Meta WhatsApp | `X-Hub-Signature-256` with `WHATSAPP_APP_SECRET`; verify handshake needs `WHATSAPP_VERIFY_TOKEN` set |
| PayFast ITN | Signature over every posted field, source IP (live mode), PayFast validate round-trip, our merchant ID, existing account, amount equals the plan price |
| Dial-tick cron | `Authorization: Bearer CRON_SECRET`; an unset secret rejects everything |
| Widget | Per-agent token; per-session and per-IP rate limits |

## Outbound requests

Tool webhooks carry `X-VoiceHub-Tool-Signature` (HMAC-SHA256 of the raw body with the agent's own secret), time out after 5 s and retry 3 times.

## Platform

- Security headers on every response: HSTS, `X-Frame-Options: DENY`, `nosniff`, strict referrer policy, restrictive permissions policy. The dashboard and API send `X-Robots-Tag: noindex`.
- Server actions use Next.js's same-origin check (the previous `allowedOrigins: ['*']` override was removed).
- Upstream error details are logged server-side and never returned to browsers (`src/lib/apiError.ts`).
- Apollo keys are encrypted with AES-256-GCM.

## Reporting a vulnerability

Email hello@nzimasolutions.co.za with details and steps to reproduce. Please don't test against other customers' data.
