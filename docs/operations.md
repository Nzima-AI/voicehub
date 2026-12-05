# Operations runbook

## Health

| Check | Healthy |
|---|---|
| `GET https://YOUR-APP/api/health` | `200 {"ok":true,"database":true}`; `503` means the database is unreachable |
| `GET https://RUNTIME/healthz` | `200 {"ok":true}` |
| `/dashboard/settings/setup` | Services you sell show Connected; runtime not "Not reachable" |

Point an uptime monitor (for example Better Stack or UptimeRobot) at both health URLs every minute.

## Logs

- Web: Vercel → project → Logs. Useful prefixes: `[payfast-itn]`, `[inbound-text]`, `[api-error]`, `[email]`, `[billing]`.
- Runtime: Render → service → Logs.

## Common incidents

**Customers get “I'm passing you to one of our team members” on every message.**
No AI provider is reachable. Check `GROQ_API_KEY`/`OPENAI_API_KEY` and the provider's status page. Conversations are safe in Needs a person.

**A plan didn't turn Active after payment.**
Search Vercel logs for `[payfast-itn]`. Each rejection names the failed check: signature, source IP, PayFast validate, merchant, account, or amount. A signature mismatch usually means `PAYFAST_PASSPHRASE` differs from the PayFast dashboard.

**Calls ring out.**
Runtime down or asleep: check `/healthz` and that the Render plan isn't the free tier. Then confirm the number's voice webhook points at the runtime and the agent has the Voice channel.

**WhatsApp messages aren't answered.**
Check the webhook in Meta is verified and subscribed to `messages`, `WHATSAPP_APP_SECRET` matches the Meta app, and the business number is added under Numbers with a WhatsApp-enabled agent.

**Someone is locked out.**
An owner or admin opens Account and team → the person's key icon → sends the one-time reset link (valid 2 hours). With email switched on, the person can use “Forgot your password?” instead.

**A teammate must lose access now.**
Account and team → remove. Their next request is refused; no need to wait for the session to expire.

## Secrets rotation

| Secret | Effect of rotating |
|---|---|
| `NEXTAUTH_SECRET` | Signs everyone out; voids open invite and reset links |
| `RUNTIME_API_SECRET` / `CONTROL_PLANE_API_SECRET` | Change both together, then redeploy both services |
| `APOLLO_KEY_ENCRYPTION_SECRET` | Stored Apollo keys become unreadable; workspaces must re-enter them |
| Database password | Update `DATABASE_URL` and `DIRECT_URL` in Vercel, then redeploy |
| Provider API keys | Update and redeploy; no data impact |

## Backups

Supabase takes daily backups on paid plans; confirm the plan includes point-in-time recovery before launch. Deleting a workspace in the app is immediate and permanent apart from those backups.
