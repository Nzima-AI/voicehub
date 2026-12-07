# Deployment

## Web (Vercel)

- Project `voicehub` on the Nzima team (`ndumiso1`), root directory `voicehub-web`. Pushing to `main` deploys production.
- If a push doesn't produce a deployment within a few minutes (missed webhook or a daily deploy limit), deploy from the CLI at the repo root:

  ```bash
  vercel deploy --prod --yes --global-config ~/.vercel-nzima --scope ndumiso1 --project voicehub
  ```

- Build: `prisma generate && next build`. The build does **not** change the database.

## Database (Supabase)

Project `qcobgskhmgwjjvwmaqjw` (eu-west-1). Schema changes are applied by hand, after review, never by the build:

```bash
cd voicehub-web
DATABASE_URL=… DIRECT_URL=… npx prisma db push   # additive changes only; read the diff it prints
```

Apply schema changes **before** deploying code that needs them. Prefer additive changes (new tables or nullable columns) so the running version keeps working.

## Runtime (Render)

`render.yaml` defines the service (Frankfurt, starter plan; the free tier sleeps and drops the first call). Create it from the Blueprint, fill the `sync: false` secrets, and check `GET https://…onrender.com/healthz`. Then set the web's `RUNTIME_PUBLIC_URL` to the Render URL.

If upgrading a runtime that predates signed agent lookups, set matching
`CONTROL_PLANE_API_SECRET` and `RUNTIME_API_SECRET` values. Deploy the signing
runtime and confirm an uncached lookup succeeds through it before enforcing
signatures on the web. Once web verification is active, runtime rollbacks
must also sign agent lookups.

## Going live checklist

1. Required web variables set (see `environment.md`); `NEXTAUTH_SECRET` is long and random.
2. `/api/health` returns `{"ok":true}`.
3. `/dashboard/settings/setup` shows every service you sell as connected and the runtime as reachable.
4. PayFast: `PAYFAST_MODE=live`, live merchant ID and key, and `PAYFAST_PASSPHRASE` set both here and in the PayFast dashboard. Do one real low-value payment and confirm the plan turns Active.
5. Email: `RESEND_API_KEY` and a verified `EMAIL_FROM` domain, so people can reset their own passwords.
6. WhatsApp webhook verified in Meta; a test message gets a reply.
7. A test call to a purchased number is answered and appears under Calls.
8. GitHub secrets `APP_URL` and `CRON_SECRET` set; the dial-tick workflow run succeeds.
9. Privacy policy and terms reviewed by your attorney; the Information Officer named.
10. Rotate any credential that has been shared in chat or email, including the database password.
