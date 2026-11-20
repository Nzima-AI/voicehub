# VoiceHub

AI voice agents for South African businesses: phone, WhatsApp and web chat.

## Next development phase

Start with **Phase 1 · Service Desk and inbox foundation**. The next release adds a shared customer timeline and pilot email inbox, followed by AI reply and follow-up automation and email marketing.

[Read the implementation blueprint](docs/roadmap/VoiceHub-integration-blueprint.md) · [Download the Word document](docs/roadmap/VoiceHub-integration-blueprint.docx)


| Folder | What it is | Hosted on |
|---|---|---|
| [`voicehub-web/`](voicehub-web) | Control plane: sign-up, agent builder, numbers, campaigns, billing (Next.js) | Vercel (root directory `voicehub-web`) + Supabase Postgres |
| [`voicehub-runtime/`](voicehub-runtime) | Live call server: Twilio ↔ Deepgram ↔ Groq ↔ Cartesia (Node.js) | Render, via [`render.yaml`](render.yaml) |

The two talk over HMAC-signed HTTP. `RUNTIME_API_SECRET` in Vercel must
exactly match `CONTROL_PLANE_API_SECRET` in Render.

[`.github/workflows/dial-tick.yml`](.github/workflows/dial-tick.yml) runs
the outbound campaign dialer every 5 minutes (needs the `APP_URL` and
`CRON_SECRET` repo secrets).

Setup and deploy steps are in each folder's README.
