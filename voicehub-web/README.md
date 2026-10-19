# VoiceHub Web — Control Plane

The account/billing/agent-builder side of VoiceHub. Deployed on Vercel.
Talks to `voicehub-runtime` (the Node.js Twilio/Deepgram/LLM/Cartesia service)
over a signed HTTP contract — this app never touches live call audio.

## What's here

- **Auth**: email/password via NextAuth (credentials provider, JWT sessions).
  A user can belong to more than one Account (`AccountUser` join table) —
  useful for reseller/agency staff managing several tenant sub-accounts. An
  account switcher in the sidebar (`AccountSwitcher.tsx`) appears
  automatically once a user has more than one.
- **Agent builder**: `/dashboard/agents` — create/edit an agent's system
  prompt, first message, TTS voice, and escalation rules (SIP URI + trigger
  phrases).
- **Tools builder**: `/dashboard/agents/[agentId]/tools` — tenants define
  their own mid-call functions: a name/description/parameters (what the LLM
  sees, converted to OpenAI's function-calling schema in
  `src/lib/toolSchema.ts`) plus a handler the LLM never sees — **webhook**
  (forwards `{ tool, arguments, account_id, call_sid }` to the tenant's own
  URL and returns their JSON response), **static** (always returns the same
  canned JSON — opening hours, a policy blurb), or **builtin**
  (VoiceHub-provided — `create_lead`, `mark_do_not_contact`, `create_ticket`).
  Dispatch lives in `src/lib/toolDispatch.ts` — shared by voice
  (`calls/events/route.ts`) AND the text channels below, so a tool behaves
  identically no matter which channel triggered it. Add more builtins there
  as they're worth offering every tenant.
- **Knowledge bases**: `/dashboard/knowledge-bases` — paste in reference
  material (FAQs, policies, pricing), attach it to one or more agents from
  the agent form. Chunked and embedded for real semantic search
  (`src/lib/knowledgeBase.ts`, `src/lib/embeddings.ts`) when `OPENAI_API_KEY`
  is set, falling back to keyword matching otherwise. An agent with a KB
  attached automatically gets a `search_knowledge_base` tool it can call
  mid-conversation — on voice calls too, via the same tool-calling path
  every other tool already uses, with no Runtime changes needed.
- **Inbound customer-service features**: creating a new agent now starts
  with a template picker (`/dashboard/agents/new`, `src/lib/agentTemplates.ts`)
  — Customer Service prefills a support-oriented system prompt, greeting,
  business hours, and a `create_ticket` tool; Sales/Outbound prefills
  `create_lead` + `mark_do_not_contact` for campaign work. Any agent can set
  **business hours** (Africa/Johannesburg) with an after-hours greeting the
  control plane swaps in automatically for inbound calls outside that
  window — the Runtime doesn't know or care, it just gets a different
  `first_message` from `/agents/resolve`. This substitution deliberately
  only ever applies to inbound calls (the resolve endpoint now takes a
  `direction` param) — an outbound campaign call happening outside business
  hours is still the business calling the lead, not the reverse.
- **Support tickets**: `/dashboard/tickets` — raised via the new
  `create_ticket` builtin tool, separate from Lead (a Lead is a sales
  opportunity; a ticket is "something's wrong, follow up"). Priority and
  status are settable inline.
- **WhatsApp channel**: `/api/whatsapp/webhook` — Meta Cloud API webhook.
  Resolves the agent from the same `PhoneNumber.e164` table voice numbers
  use (a tenant can point one number at both channels), runs the message
  through `src/lib/textChatEngine.ts` (same tool-calling loop as voice, no
  audio), and replies over WhatsApp. Conversation history persists per
  contact in the new `Conversation` model. Enable the channel per agent
  from the agent edit form's Channels checkboxes.
- **Web widget**: `/dashboard/agents/[agentId]/widget` — generates an embed
  snippet (`public/widget.js`, a self-contained vanilla-JS chat bubble, zero
  dependencies) keyed to the agent's public `widgetToken` — not an
  account-scoped secret, safe to paste into any site's HTML. Backed by
  `/api/widget/chat` (CORS-enabled) and `/api/widget/config` (serves the
  agent's name/first message to the widget). Regenerate the token from the
  same page if a snippet leaks.
- **Marketing site**: `/` — hero, "how it works", feature grid, and the
  existing pricing tiers, plus a footer. Still copy/design, not a redesign —
  swap in real testimonials/logos once there are some.
- **Numbers**: `/dashboard/numbers` — add a Twilio number (E.164) and assign
  which agent answers it. Doesn't provision the number in Twilio itself —
  that's still a manual step (buy/port the number, point its voice webhook
  at the Runtime's `/voice/incoming`) — this page only controls the
  number → agent mapping the Runtime reads on each call.
- **Billing**: ZAR pricing tiers (`src/lib/pricing.ts`), PayFast hosted
  checkout (`src/lib/payfast.ts`) + ITN webhook
  (`/api/billing/payfast/itn`). The chosen plan rides through checkout in
  PayFast's `custom_str1` field and is read back out on activation — no more
  hardcoded plan on payment success. The ITN handler runs all three checks
  from PayFast's own integration guide before touching billing state:
  signature, source-IP (resolved live against PayFast's published
  hostnames), and the `validate` round-trip.
- **Runtime contract** — the two endpoints `voicehub-runtime`'s
  `controlPlaneClient.js` already expects:
  - `GET /api/voicehub/v1/agents/resolve?number=+27...` — resolves which
    agent owns a dialled number.
  - `POST /api/voicehub/v1/calls/events` — HMAC-signed call lifecycle events
    (`tool_call`, `escalation_screen_pop`, `status_callback`, `call_ended`).
    `tool_call` is dispatched through a small switch in that route — add
    real cases there as tenants configure tools on their agents (only
    `create_lead` is wired for real right now).
- **Outbound campaigns**: `/dashboard/campaigns` — tenants connect their own
  Apollo.io account (`/dashboard/settings/apollo`), search Apollo for leads
  right from the campaign creation form, and set up a paced auto-dialer:
  concurrency limit, calling-hours window (Africa/Johannesburg), and an
  explicit consent acknowledgement checkbox before it can go live. A GitHub
  Actions schedule (`.github/workflows/dial-tick.yml` at the repo root, `/api/campaigns/dial-tick`) tops up in-flight
  calls to the concurrency limit every 5 minutes, skipping anything on the
  account's Do Not Contact list and retrying no-answers up to 3 times an
  hour apart. **This is the one place in the app where the control plane
  places a call** (via `src/lib/twilioOutbound.ts`, Twilio's REST API) —
  the actual audio still only ever runs on the Runtime, which now has a
  `/voice/outbound-answer` TwiML endpoint alongside `/voice/incoming` to
  answer into. Leads that ask not to be called again mid-call can be
  captured automatically via the new `mark_do_not_contact` builtin tool.

## Local setup

```bash
cp .env.example .env
npm install
npx prisma db push      # creates tables from prisma/schema.prisma
npm run dev
```

Create your first account via `/signup`, then add an agent under
`/dashboard/agents/new`, then attach a number to it under
`/dashboard/numbers`. To actually receive calls you still need a real number
provisioned in Twilio pointed at `voicehub-runtime`'s `/voice/incoming`.

To test the dialer locally without waiting for the cron schedule, just hit
it directly: `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/campaigns/dial-tick`.

## Deploy (GitHub + Vercel + Supabase)

1. **Supabase**: create a project. From **Connect → ORMs → Prisma**, copy
   the pooled URL (port 6543) as `DATABASE_URL` and the direct URL (port
   5432) as `DIRECT_URL`. pgvector is available on every Supabase project.
2. **GitHub**: push this repo.
3. **Vercel**: import the repo and set every var from `.env.example`.
   `RUNTIME_API_SECRET` must exactly match `CONTROL_PLANE_API_SECRET` on
   the runtime (Render), and `RUNTIME_PUBLIC_URL` is the runtime's
   `https://….onrender.com` origin.
4. Create the tables once, from your machine, with the Supabase URLs in
   `.env`: `npx prisma db push`.
5. **Campaign dialer**: `.github/workflows/dial-tick.yml` (at the repo root) calls
   `/api/campaigns/dial-tick` every 5 minutes. Add repo secrets `APP_URL`
   and `CRON_SECRET` (same value as in Vercel). It is a no-op until they
   are set. Vercel Cron is not used because Hobby only allows daily crons.

## Known gaps / next hardening pass

- **POPIA/legal review is still genuinely outstanding — no code fixes this.**
  The consent step keeps a proper audit record (who, when), but that's
  record-keeping, not a substitute for actual legal sign-off on your
  outbound consent basis. Get real legal review before dialing at volume.
- **Env var validation only warns, doesn't block** — `checkRequiredEnvVars()`
  (`src/lib/envCheck.ts`) logs loudly on cold start if `DATABASE_URL`,
  `NEXTAUTH_SECRET`, `RUNTIME_API_SECRET`, or `APOLLO_KEY_ENCRYPTION_SECRET`
  are missing in production, but Next.js's serverless-per-function model
  doesn't have a clean "refuse to boot" hook the way a long-running Node
  process does — check the function logs after every deploy, don't assume
  a silent deploy means these are actually set.
- **Knowledge base indexing runs inline on save, not as a background job** —
  fine for FAQ-page-sized content, but a genuinely large document pasted
  into `/dashboard/knowledge-bases` will make that save request slow
  (chunking + embedding every chunk happens before the page redirects).
  Worth moving to a queue once tenants upload bigger documents.
- **No file upload for knowledge bases** — content goes in as pasted text
  only; no PDF/DOCX upload or URL-crawl yet.

### Fixed this pass (knowledge base: real semantic search)

- **There was no way to actually create a knowledge base at all** — found
  while starting this phase: the `KnowledgeBase` model and `Agent.knowledgeBaseId`
  relation existed in the schema since early on, but no UI ever let a
  tenant create one or attach it to an agent. `/dashboard/knowledge-bases`
  (list/create/edit) and a selector on the agent form close that gap —
  without it, none of the retrieval work below had anything to retrieve.
- **Real embedding-based retrieval, not just keyword overlap** — knowledge
  bases are now chunked (`chunkText`), embedded (OpenAI
  `text-embedding-3-small`, since Groq doesn't offer an embeddings
  endpoint), and stored in pgvector (`KnowledgeChunk`, needs
  `extensions = [vector]` — Neon/Supabase support this, confirm your
  provider does too). `retrieveRelevantChunks` does real cosine-similarity
  search at query time. Keyword overlap (`selectRelevantContext`) is kept
  as the fallback whenever embeddings aren't available — no `OPENAI_API_KEY`,
  or a KB saved before being (re-)indexed.
- **Voice's per-turn retrieval gap is actually solved now, via a tool, not
  a runtime change** — previously documented as "can't do per-turn
  relevance for voice, the system prompt is fixed once at call start."
  That's still true, but it doesn't matter anymore: a new auto-injected
  `search_knowledge_base` tool (added automatically whenever an agent has
  a KB attached — not something a tenant configures) lets the LLM pull
  specific info on demand mid-conversation, using the SAME tool-calling
  mechanism that already works mid-call for voice. No Runtime changes
  needed at all. The hard-capped eager context in `/agents/resolve` stays
  as a small always-present baseline so common questions don't need a
  tool round-trip, but it's no longer the only way voice gets KB content.

### Fixed this pass (production-readiness pass)

- **Signature-verified webhooks now rate-limited too** — WhatsApp
  (`/api/whatsapp/webhook`, 20/min per sender) and PayFast's ITN
  (`/api/billing/payfast/itn`, 10/hour per account) previously relied
  entirely on signature verification. That still stops a forged request,
  but nothing capped how many genuinely-signed-looking requests could hit
  either endpoint — this is defense-in-depth on top of the existing
  checks, not a replacement for them.
- **Apollo's async phone-reveal is now actually built** — the gap flagged
  last time. `PendingPhoneReveal` tracks a reveal that didn't resolve
  synchronously; `/api/apollo/webhook` receives Apollo's delayed callback
  (authenticated by an unguessable per-request token in the callback URL —
  Apollo doesn't document a signature scheme the way Meta/PayFast do, so
  this is the practical substitute); `/api/apollo/reveal-status` lets
  `CampaignLeadPicker.tsx` poll for the result for up to ~30s.
- **No more raw error text sent to clients** — `apollo/search`,
  `apollo/reveal-phone`, `numbers/search`, and `numbers/purchase` were all
  doing `NextResponse.json({ error: String(err) })`, which can leak
  upstream (Twilio/Apollo/Prisma) internals to a browser. Now logged in
  full server-side and returned as a generic, safe message
  (`src/lib/apiError.ts`). The one exception is `numbers/purchase`'s
  DB-write-after-successful-Twilio-purchase case, which still tells the
  tenant their confirmed number explicitly — that's their own new phone
  number, not sensitive, and they need it to recover manually.
- **Rate limiting on signup and login** — signup is capped at 5/hour per
  source IP (`src/app/(auth)/signup/page.tsx`); login attempts are capped
  at 10 per 15 minutes per email (`src/lib/auth.ts`'s `authorize()`) —
  keyed by email rather than IP since NextAuth v4 doesn't reliably expose
  the caller's IP to credentials providers across deploy targets, and
  email is what actually matters for blunting credential-stuffing against
  one account. Both reuse the existing Postgres-backed `checkRateLimit`.
- **Knowledge base no longer dumps the entire document into every LLM
  call** — WhatsApp/webchat now select only the paragraphs relevant to the
  actual current message (`selectRelevantContext` in
  `src/lib/knowledgeBase.ts`), scored by keyword overlap. Voice can't do
  this as precisely (the runtime fixes its system prompt once at call
  start, with no mechanism to refresh it mid-call) so `/agents/resolve`
  falls back to a hard 4000-character cap there instead — better than
  unbounded, not as good as real per-turn selection.
- **DB indexes added for the highest-traffic query patterns** —
  `CampaignLead(campaignId, status)` (the dial-tick cron's core query,
  every 5 minutes per running campaign), `Call(accountId, createdAt)`,
  `Lead(accountId, createdAt)`, `SupportTicket(accountId, status)`,
  `BillingUsage(accountId, periodStart, periodEnd)`.
- **Env var validation at cold start** — see the gap note above; this is
  the mitigation, not a complete fix.
- **`voicehub-runtime` got a full production-hardening pass in the same
  session** — retry/dead-letter logging for its control-plane webhook
  posts, a real LLM fallback provider (previously stubbed), a genuine
  `/metrics` endpoint (`fly.toml` had pointed at nothing since the first
  version), graceful shutdown, 2-machine minimum instead of 1, and a fixed
  concurrency bug where consecutive TTS calls could fire without waiting
  for each other. See that repo's own README for full detail — none of it
  required changes on this side.

### Fixed in earlier passes

- Leads page (`/dashboard/leads`), mirroring Tickets — clarified in-repo
  that `Lead` (CRM contact) and `CampaignLead` (dial-list target) are
  different models despite the shared word.
- Twilio numbers can be bought directly from the app (auto-configures the
  Runtime webhook) — no console step for a new number anymore.
- Apollo API keys encrypted at rest (AES-256-GCM); `session.email` bug
  fixed (was never populated, silently breaking anything that read it);
  campaign consent got an audit trail (who/when — still not legal review);
  campaign-level reporting (contact rate, cost, opt-outs); WhatsApp webhook
  signature verification; bounded conversation history; widget rate
  limiting; tool webhooks signed and retried per-agent.

## After pulling these changes

**Before `npx prisma db push`**, make sure your database actually supports
pgvector — `extensions = [vector]` in `schema.prisma` has Prisma issue
`CREATE EXTENSION IF NOT EXISTS vector;` for you, but the database itself
needs to support that extension (Neon and Supabase both do; confirm if
you're on something else). Then run `npx prisma db push` — on top of
everything from earlier passes, this adds `PendingPhoneReveal`,
`KnowledgeChunk`, and their indexes, plus `KnowledgeBase.indexedAt`/`updatedAt`.

Set `OPENAI_API_KEY` for real semantic search over knowledge bases — without
it, retrieval still works, just via keyword matching instead of embeddings.

No `voicehub-runtime` changes needed for the knowledge-base feature — the
`search_knowledge_base` tool works through the Runtime's existing
tool-calling path. Redeploy it anyway if you haven't since the last
production-hardening pass (see its own README).
