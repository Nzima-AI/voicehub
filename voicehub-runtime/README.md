# VoiceHub Runtime

The real-time voice engine for the VoiceHub SaaS platform. This is the piece
your pitch deck already specced: an event-driven, full-duplex streaming
pipeline connecting Twilio ⇄ Deepgram (STT) ⇄ Groq/Llama-3 (LLM) ⇄ Cartesia
(TTS), deployed on Render.

**This service never stores tenant data.** The VoiceHub control plane — a
Next.js app on Vercel — is the single source of truth for accounts, agents,
billing, and CRM. This Runtime only:
1. Resolves which agent owns an incoming call (`GET /agents/resolve?number=...`)
2. Runs the live audio pipeline for the duration of the call
3. Pushes call events (started, tool calls, escalations, ended + cost) back
   to the control plane via signed webhooks (`POST /calls/events`)

## Call flow

```
Caller dials number                          OR   Control plane places an outbound call
  → Twilio webhook: POST /voice/incoming            (voicehub-web's placeOutboundCall, for
  → TwiML opens a <Stream>, direction=inbound         Apollo-sourced campaign leads)
                                                    → Twilio webhook: POST /voice/outbound-answer
                                                    → TwiML opens a <Stream>, direction=outbound,
                                                      campaign_lead_id + agent_id as query params
  ─────────────────────────────┬─────────────────────────────────────────────────────────
                                ▼
  → CallSession resolves agent config from the control plane (cached 30s) — always keyed
    on the BUSINESS number, never the caller/lead's own number (see twilioRoutes.js)
  → Deepgram STT socket + Cartesia TTS socket opened for this call
  → Agent speaks first_message
  → Loop: caller audio → STT final transcript → LLM (streamed, sentence by
    sentence, AWAITED in order — see "Fixed" below) → each sentence → TTS →
    audio frames → Twilio
  → Barge-in: Deepgram's VAD "SpeechStarted" event fires the instant the
    caller starts talking → Twilio playback is cleared + in-flight TTS
    context cancelled, same turn
  → Tool calls (CRM lookups, bookings) relayed to the control plane, whose
    JSON response IS the tool's return value fed back into the LLM; filler
    audio plays CONCURRENTLY with the tool call to mask its latency, and
    the code always waits for the filler to finish before speaking
    whatever comes next, so two TTS calls are never in flight at once
  → Escalation trigger phrase detected → context summary posted to the
    control plane (CRM screen-pop) → SIP REFER hands the call to a human
  → Call ends → full transcript + per-leg cost breakdown (+ campaign_lead_id,
    if this was an outbound campaign call) posted to the control plane
```

Outbound calls that are never answered (no-answer/busy/failed) never reach
the media stream at all — they're caught by `/voice/status` instead, which
now forwards `campaign_lead_id` from the query string so the control
plane's dialer can mark that lead appropriately and try again later.

## Required control-plane REST contract

The Vercel app needs to expose, under `/api/voicehub/v1`:

- `GET /agents/resolve?number={e164}&direction={inbound|outbound}` → agent
  config (system prompt, tools, voice, escalation rules, knowledge base
  context) — see the expected shape documented inline in
  `src/services/controlPlaneClient.js`. `direction` matters on the
  control-plane side: for `inbound` calls outside an agent's configured
  business hours, the control plane swaps `first_message` for the agent's
  after-hours greeting — this deliberately never happens for `outbound`,
  since that's the business calling the lead, not the other way round.
- `POST /calls/events` → accepts `tool_call`, `escalation_screen_pop`,
  `status_callback`, and `call_ended` event types, each signed with an
  HMAC-SHA256 header (`X-VoiceHub-Signature`) over the raw JSON body using
  the shared `CONTROL_PLANE_API_SECRET`. For `tool_call`, the JSON response
  body is read back by `mediaStreamHandler.js` and handed to the LLM as the
  tool's result — this endpoint must respond with real data, not just a log
  acknowledgement.

This is already implemented on the control-plane side — see `voicehub-web`'s
`src/app/api/voicehub/v1/*`.

## Observability

`GET /metrics` (Prometheus text format, `src/lib/metrics.js`) exposes:
`voicehub_active_calls` (gauge), `voicehub_calls_total`,
`voicehub_call_errors_total`, `voicehub_control_plane_post_failed_total`,
`voicehub_control_plane_retry_success_total`,
`voicehub_llm_fallback_used_total`, `voicehub_llm_generation_failed_total`,
`voicehub_cartesia_unrecognized_message_total`,
`voicehub_cartesia_socket_error_total`, `voicehub_cartesia_speak_timeout_total`,
`voicehub_dead_letter_queued_total`, `voicehub_dead_letter_replayed_total`.
No external dependency (no prom-client) — just enough to scrape into
whatever you already use (Grafana Cloud, etc.).

## Local setup

```bash
cp .env.example .env      # fill in Twilio/Deepgram/Groq/Cartesia/control-plane keys
npm install
npm run dev
```

Point a Twilio number's voice webhook at `https://<your-tunnel>/voice/incoming`
(use `ngrok` for local testing — Twilio needs a public HTTPS URL).

## Load testing

```bash
npm run loadtest -- --url ws://localhost:8080/media-stream --calls 50 --ramp-ms 3000
```

**Read this before trusting the result**: `loadtest/simulate-calls.js` only
exercises this Node process's own connection handling (WS accept, the
resolve() call to the control plane) — it does NOT exercise Deepgram,
Cartesia, or Groq, because doing that for real needs live API credentials
and would cost real money per simulated call. There's no way to load-test
the full audio pipeline without either live provider credits or mocking all
three — neither is done here. Treat this as a floor-level smoke test, not
the real sub-800ms-P90 latency test the original roadmap's Wk 6-7 phase
calls for — that one needs actual pilot traffic or paid test credits
against the real providers.

## Deploy to Render

The repo root has a `render.yaml` Blueprint (with `rootDir: voicehub-runtime`), so there is no Docker or
server setup to do:

1. Push this repo to GitHub.
2. In Render: **New → Blueprint**, pick the repo. Render reads
   `render.yaml` and creates the `voicehub-runtime` web service.
3. Fill in the secrets it prompts for (Twilio, Deepgram, Groq, Cartesia,
   `CONTROL_PLANE_API_BASE`, `CONTROL_PLANE_API_SECRET`, `CRON_SECRET`).
   `CONTROL_PLANE_API_SECRET` must exactly match `RUNTIME_API_SECRET` in
   the Vercel app.
4. Once it is live, check `https://<service>.onrender.com/healthz`, and
   set the web app's `RUNTIME_PUBLIC_URL` to that same origin.

`PUBLIC_HOSTNAME` does not need setting: Render provides
`RENDER_EXTERNAL_HOSTNAME` and `src/config.js` falls back to it. Set
`PUBLIC_HOSTNAME` only if you put a custom domain in front of the service.

Every push to `main` redeploys. Render starts the new instance before
sending SIGTERM to the old one, so the graceful-shutdown drain below lets
in-progress calls finish (Render allows 30s by default).

The service runs on Render's free plan. A free service sleeps after 15
minutes without inbound traffic, and a sleeping service can't answer Twilio
in time, so `src/index.js` keeps it awake: every 4 minutes it requests its
own `RENDER_EXTERNAL_URL/healthz`. The same timer calls the web app's
5-minute job (`CONTROL_PLANE_TICK_URL`, with `CRON_SECRET`), because GitHub's
`*/5` schedule only fires every few hours. The free instance has 512 MB and a
fraction of a CPU: fine for testing and a few calls at once; move to a paid
instance before real call-centre volume.

The service starts without provider keys (the Deepgram and Twilio clients are
created on first use), so `/healthz` passes before keys are added; calls only
work once they are.

## Known gaps / next hardening pass

- **Cartesia wire format still can't be fully verified without a live
  account** — mitigated as much as code can: an unrecognized message type
  is now logged loudly (`voicehub_cartesia_unrecognized_message_total`)
  instead of silently ignored, and `speak()` always resolves or rejects
  within 10s instead of potentially hanging the call forever if the
  expected `done`/`chunk`/`error` shape doesn't show up. Still worth an
  actual test call against a real Cartesia account before trusting this
  blind.
- **Dead-letter queue is not durable across restarts on Render** —
  `DATA_DIR` defaults to the instance's ephemeral disk, so queued events
  survive a control-plane outage within one instance's uptime, but not a
  redeploy or restart. For durability, attach a Render persistent disk and
  set `DATA_DIR` to its mount path (note: an attached disk disables
  zero-downtime deploys on Render), or move the queue to Postgres.
- **No load testing against the real providers** — see the Load Testing
  section above; the included script only tests this process's own
  concurrency handling, not Deepgram/Cartesia/Groq under real load.
- **Single instance in Frankfurt** — Render has no African region, so
  audio round-trips to Europe (roughly 150-200ms extra versus a
  Johannesburg host). Measure it on real test calls. A Starter instance is
  one instance, so a crash drops in-progress calls; scale to 2+ instances
  in Render once there is real traffic.

### Fixed since last pass

- **Control-plane retries are now actually durable (with the volume set
  up)** — previously, a final-attempt failure just logged the event and
  gave up. `src/lib/deadLetterQueue.js` appends it to a local
  `dead-letter.jsonl` file instead, swept on boot and every 60s
  afterward — so an event queued while the control plane was down gets
  replayed automatically once it recovers, without needing a restart. See
  the gap above for the one manual setup step this still needs.
- **LLM fallback is now actually wired in** — previously stubbed in config
  only. `llmEngine.js` now really does retry against
  `LLM_FALLBACK_BASE_URL`/`LLM_FALLBACK_API_KEY`/`LLM_FALLBACK_MODEL` if the
  primary (Groq) fails before any content has streamed for that turn. Once
  content has started streaming, a provider switch is deliberately NOT
  attempted — the caller may already have heard a partial sentence, and
  restarting on a different provider mid-reply would be a worse experience
  than the existing generic "having trouble" recovery.
- **Fixed a real concurrency bug**: sentence and filler-audio callbacks
  from the LLM engine were never awaited, meaning consecutive TTS `speak()`
  calls could fire concurrently and interleave audio frames, and
  `currentSpeechContextId`/barge-in state could get clobbered by whichever
  call finished last. Sentences are now spoken strictly in order; tool-call
  filler audio still overlaps with the tool call itself (that's the actual
  point of it — masking the tool's latency) but is always awaited to
  finish before the next thing gets spoken.
- **Metrics endpoint actually exists now** — `fly.toml` has declared a
  `[metrics]` scrape target since this project's very first version,
  pointed at a port nothing was ever listening on. `GET /metrics` is real
  now (see Observability above), and `fly.toml`'s metrics port was
  corrected to match.
- **Graceful shutdown** — `SIGTERM` now stops accepting new connections and
  waits (up to 30s) for in-progress calls to finish before exiting, instead
  of a rolling deploy silently cutting live calls off mid-sentence.
- **Availability**: `min_machines_running` bumped from 1 to 2, a
  concurrency limit added, rolling deploy strategy set.
