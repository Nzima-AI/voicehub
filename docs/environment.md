# Environment variables

Set these in the Vercel project (web) and the Render service (runtime). `/dashboard/settings/setup` shows which web integrations are connected; it reads only whether a value is set, never the value. Placeholder values such as `your-key` or `xxx` count as not set.

## voicehub-web (Vercel)

### Required

| Variable | What it is |
|---|---|
| `DATABASE_URL` | Supabase pooler URL, port 6543, with `?pgbouncer=true` |
| `DIRECT_URL` | Supabase pooler URL, port 5432 (used by `prisma db push`) |
| `NEXTAUTH_SECRET` | Random 32+ bytes. Signs sessions, invite links and reset links; changing it signs everyone out and voids open links |
| `NEXTAUTH_URL` | The app's public URL |
| `NEXT_PUBLIC_APP_URL` | The app's public URL, no trailing slash (used in links, PayFast return URLs and the widget snippet) |

### Integrations (each optional; features wait politely without them)

| Variable | Enables |
|---|---|
| `GROQ_API_KEY` and/or `OPENAI_API_KEY` | AI replies on WhatsApp and web chat. Without either, conversations go to Needs a person |
| `OPENAI_API_KEY` | Knowledge-base embeddings (otherwise keyword search) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | Buying numbers and outbound campaign calls |
| `TWILIO_NUMBER_REGISTRATION` | Optional JSON with `accountId`, `prefix`, `addressSid` and optional `bundleSid`. Use the qualifying Twilio records for that VoiceUp account and number prefix. |
| `RUNTIME_PUBLIC_URL`, `RUNTIME_API_SECRET` | Talking to the voice runtime. `RUNTIME_API_SECRET` must equal the runtime's `CONTROL_PLANE_API_SECRET` |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_API_VERSION` | WhatsApp Cloud API |
| `PAYFAST_MERCHANT_ID`, `PAYFAST_MERCHANT_KEY`, `PAYFAST_PASSPHRASE`, `PAYFAST_MODE` | Payments. `PAYFAST_MODE=sandbox` uses PayFast's sandbox; `live` requires the passphrase (PayFast rejects live subscriptions without one) |
| `APOLLO_KEY_ENCRYPTION_SECRET` | 32 bytes, base64 (`openssl rand -base64 32`). Encrypts each workspace's Apollo key |
| `RESEND_API_KEY`, `EMAIL_FROM` | Password resets, email confirmation and team alerts. Without them, admins share reset links from Account and team and alerts show only in the bell |
| `RESEND_INBOUND_SECRET`, `INBOUND_EMAIL_DOMAIN` | Shared email inbox. Point the domain's MX at Resend receiving (or use the `<id>.resend.app` address), add a Resend webhook for `email.received` to `{NEXT_PUBLIC_APP_URL}/api/email/inbound`, and put its signing secret here |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Lists approved WhatsApp templates, so staff can message a customer after the 24-hour window |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Calendar bookings. OAuth client (web) with redirect URI `{NEXT_PUBLIC_APP_URL}/api/integrations/google/callback`, Calendar API enabled |
| `APOLLO_KEY_ENCRYPTION_SECRET` | 32-byte base64 key that also encrypts two-step sign-in secrets and shop/calendar tokens; never rotate without re-encrypting |
| `CRON_SECRET` | Bearer token the GitHub dial-tick workflow sends |
| `PLATFORM_STAFF_EMAILS` | Comma-separated emails of VoiceHub staff. They see **Custom plans** in the sidebar, set negotiated pay-as-you-go terms and mark EFT invoices paid, and get custom plan requests by email |
| `INVOICE_BANK_DETAILS` | Banking details printed on custom-plan (EFT) invoices; use `\n` line breaks. Without it, invoices say the team emails the details |

## voicehub-runtime (Render)

| Variable | What it is |
|---|---|
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | Validating Twilio webhooks and controlling calls |
| `DEEPGRAM_API_KEY` | Speech to text |
| `GROQ_API_KEY`, `OPENAI_API_KEY` | Replies (OpenAI only for agents set to it) |
| `CARTESIA_API_KEY`, `CARTESIA_DEFAULT_VOICE_ID` | Text to speech |
| `CONTROL_PLANE_API_BASE` | `https://YOUR-APP/api/voicehub/v1` |
| `CONTROL_PLANE_API_SECRET` | Same value as the web's `RUNTIME_API_SECRET` |
| Optional | `LLM_PROVIDER`, `GROQ_MODEL`, `OPENAI_MODEL`, `DEEPGRAM_MODEL`, `CARTESIA_MODEL`, `LLM_FALLBACK_*`, `RATE_*_PER_MIN`, `LOG_LEVEL`, `TWILIO_VALIDATE_SIGNATURE` |

## GitHub Actions secrets

`APP_URL` (no trailing slash) and `CRON_SECRET` (same as the web's) for the dial-tick workflow.
