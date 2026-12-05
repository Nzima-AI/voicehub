# VoiceHub

AI customer service agents for South African businesses: phone calls, WhatsApp and web chat, with handover to a person when it matters.

| Folder | What it is | Hosted on |
|---|---|---|
| [`voicehub-web/`](voicehub-web) | Control plane: landing page, dashboard, docs, APIs, billing (Next.js 14) | Vercel (root directory `voicehub-web`) + Supabase Postgres |
| [`voicehub-runtime/`](voicehub-runtime) | Live call server: Twilio ↔ Deepgram ↔ Groq/OpenAI ↔ Cartesia (Node.js) | Render, via [`render.yaml`](render.yaml) |

## Documentation

| For | Read |
|---|---|
| Customers | The help centre at `/docs` (source: [`voicehub-web/src/app/(site)/docs/content.tsx`](voicehub-web/src/app/(site)/docs/content.tsx)) |
| How it fits together | [docs/architecture.md](docs/architecture.md) |
| Configuration | [docs/environment.md](docs/environment.md) |
| Shipping and going live | [docs/deployment.md](docs/deployment.md) |
| Running it | [docs/operations.md](docs/operations.md) |
| Security model | [docs/security.md](docs/security.md) |
| Local development | [voicehub-web/README.md](voicehub-web/README.md) |
| Roadmap | [docs/roadmap/VoiceHub-integration-blueprint.md](docs/roadmap/VoiceHub-integration-blueprint.md) |

## Quick start (local)

```bash
cd voicehub-web
cp .env.example .env.local        # fill DATABASE_URL, DIRECT_URL, NEXTAUTH_SECRET, NEXTAUTH_URL, NEXT_PUBLIC_APP_URL
npm install
npx prisma db push                # against a local or development database only
npm run dev                       # http://localhost:3000
```

Everything except sign-up, the dashboard and the demo waits for its keys; `/dashboard/settings/setup` lists what's connected.

## Health

- Web: `GET /api/health`
- Runtime: `GET /healthz`

The campaign dialer runs from [`.github/workflows/dial-tick.yml`](.github/workflows/dial-tick.yml) every 5 minutes.
