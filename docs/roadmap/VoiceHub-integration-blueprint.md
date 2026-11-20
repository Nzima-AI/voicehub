# VoiceHub integration blueprint
**Customer service, email automation and email marketing**
20 November 2026 · Implementation handover

## 1. Product direction

Build three workspaces inside VoiceHub: **Service Desk**, **Email Automation** and **Marketing**. Give them one customer timeline so a call, an email reply, a WhatsApp message and a marketing interaction can inform the next action. The core promise is simple: customers can switch channels without repeating themselves, and staff can see which conversations need a decision.

Borrow the Automation Hub’s original-thread follow-up, exception queue, document triage and first-use tour. Use VoiceHub’s own customer records, access controls and sending accounts.

## 2. Where the work goes

| Area | Existing foundation | Integration approach |
| --- | --- | --- |
| Web and data | `voicehub-web/` runs Next.js on Vercel with Prisma and Supabase Postgres. | Add the inbox, case and campaign screens here. Keep account scoping on every data read and write. |
| Live voice | `voicehub-runtime/` runs on Render. The runtime and web app already communicate over HMAC-signed HTTP. | Keep email processing out of the live call path. Extend the call event integration to attach summaries and tasks to an authorised customer case. |
| AI and support | The schema already includes agents, knowledge bases, conversations, calls, transcripts and support tickets. | Reuse account knowledge and case records where their fields fit. Give email agents their own tone, actions and approval rules. |
| Leads and campaigns | The schema already includes leads, outbound call campaigns and a do-not-contact list. | Link leads to customer records. Keep email campaign delivery and permissions channel-specific. |
| Background work | The current repository has a scheduled calling workflow. | Run email ingestion, draft generation, waiting steps and sends through durable jobs with retries, rather than through the voice runtime or a browser request. |

Reviewed against local VoiceHub checkout `77e20d5`. Recheck current code before starting.

## 3. Shared records and integration boundaries

- **Contact and identity.** Store the account, contact and verified identifiers for each channel. Link new events by a verified identifier or a staff-confirmed match. Put ambiguous matches in review. Use caller verification before exposing case details over voice.
- **Case or conversation.** Associate each thread with an account, customer, owner, status, due date and timeline. Extend the existing support ticket and conversation models where possible. Record channel, direction, source ID and timestamps on messages.
- **Attachments.** Store originals privately, validate file type and size, and expose files through scoped downloads. Run document classification separately from reply drafting. Track ambiguous, unreadable or failed items in the exception queue.
- **Permission and delivery.** Record channel, purpose, consent evidence and suppression state. Treat support correspondence and promotional marketing as distinct purposes. An outbound calling lead or an Apollo import does not confer email marketing permission.
- **Workflow and delivery attempts.** Store a published workflow version, enrollment, scheduled step, and outcomes. Use unique provider IDs and idempotency keys so retries do not duplicate messages or sends. Keep an audit trail for approval, sending, escalation and cancellation.

## 4. Build sequence

### Phase 1 · Service Desk and inbox foundation

1. Choose one pilot account and one shared support mailbox. Select its provider based on how it must receive messages and send replies from the existing address.
2. Add a signed inbound endpoint and queue. Validate provider signatures, deduplicate events, store the original message, and persist provider thread IDs plus reply headers for threading.
3. Ship an inbox with New, Waiting, Needs review and Resolved views. Include account-scoped search, ownership, due dates, source attachments and a customer timeline.
4. Connect existing signed call events to the timeline. Start with call summaries and staff-confirmed identity matches. Surface related email context to the voice agent only after verification.

**Exit check:** A customer email creates exactly one case, the case carries its attachments, and an authorised team member can see the email and call history together.

### Phase 2 · AI email automation and follow-ups

1. Classify messages into support, sales, billing or general enquiry. Extract actionable details and route ambiguous cases to a person.
2. Draft a reply using approved account knowledge. Show the sources used. Require staff approval at launch, and escalate unsupported or sensitive requests.
3. Add conditions, scheduled waits and a few actions: assign owner, flag, draft in thread, request approval and send. Start with templates and introduce a visual builder once the execution model is stable.
4. Recheck case state immediately before sending a scheduled follow-up. Pause on a customer reply, stop on resolution and surface unsuccessful attempts for staff review.

**Exit check:** A missing-information case produces an editable in-thread follow-up. When a reply arrives before the scheduled send, the follow-up is cancelled and the case owner is notified.

### Phase 3 · Email marketing

1. Add saved segments, reusable branded templates, preview, test sends, approval and scheduled broadcasts.
2. Ship one journey first: an opted-in enquiry receives a welcome email and, when relevant, a follow-up. A reply, booking, opt-out or conversion exits the journey. An unresolved support case can pause promotional messages.
3. Verify sending domains and track delivery, bounces, complaints, unsubscribes and replies. Apply suppression before every send and recheck it when queued messages are dispatched.
4. Add A/B testing and reporting once sending and attribution are reliable. Start with replies, booked calls, qualified leads and won deals, alongside deliverability.

**Exit check:** A test broadcast reaches only opted-in, eligible contacts. A queued contact who unsubscribes or books a call before dispatch receives no further journey emails.

## 5. Pitch and first-use experience

Show one end-to-end story. A customer emails about a delayed order and attaches a receipt. VoiceHub files the receipt, opens a service case and drafts an answer. The customer calls later. After verification, the voice agent picks up from the email and hands the case to a person with the receipt, thread and call summary. Staff approve an update in the original thread. A separate opted-in enquiry demonstrates a branded welcome email, and booking a call stops its nurture sequence.

Make the tour role-aware. Guide support staff to the exception queue, owners to mailbox setup and approvals, and marketers to segments and test sends. For a pitch demo, label sample events and simulated sends.

## 6. Release acceptance checklist

- [ ] Replaying the same inbound event cannot create a second case or send a second message.
- [ ] A staff user cannot access a different account’s messages, attachments, drafts or campaigns.
- [ ] An uncertain match or unsupported answer stays in review. No guessed match is exposed to a caller.
- [ ] A human can edit or reject an AI draft, and the approved send appears in the original email thread.
- [ ] Replies, case closure, opt-outs and bounces stop the appropriate scheduled sends.
- [ ] Provider failures are visible, retryable and audited. Messages with an uncertain delivery outcome are reconciled before retrying.
- [ ] The team can measure time to first useful response, overdue follow-ups, reply-to-booking conversion and qualified leads.

## 7. Decisions to make when work resumes

- Pick the pilot mailbox provider and confirm how it supports delegated sending and original-thread replies.
- Choose the email sending provider, sending domains and how to handle unsubscribe and delivery webhooks.
- Confirm retention and access rules for transcripts, original emails, attachments and AI prompts. Decide which information an agent may see on each channel.
- Decide which events stop a marketing journey and which actions require human approval.
- Start with a sample-data demo and a single live mailbox pilot before opening enrollment to more accounts.

## Source files

- `~/voicehub-monorepo/README.md` · services, deployment boundaries and signed HTTP overview
- `~/voicehub-monorepo/voicehub-web/prisma/schema.prisma` · models and account boundaries
- `~/voicehub-monorepo/voicehub-web/src/app/api/voicehub/v1/calls/events/route.ts` · existing call event ingestion
- `~/voicehub-monorepo/voicehub-web/src/app/api/whatsapp/webhook/route.ts` · existing WhatsApp entry point
- `~/voicehub-monorepo/.github/workflows/dial-tick.yml` · existing outbound call scheduling
