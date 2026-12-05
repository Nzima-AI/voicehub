import type { ReactNode } from 'react';

/**
 * The help centre. Each article states what the product does today; when a
 * feature changes, change its article here in the same commit.
 */
export interface Article { slug: string; group: string; title: string; summary: string; body: ReactNode }

const Code = ({ children }: { children: string }) => <pre className="vh-doc-code"><code>{children}</code></pre>;
const Note = ({ children }: { children: ReactNode }) => <aside className="vh-doc-note">{children}</aside>;

export const GROUPS = ['Start here', 'Channels', 'Working with customers', 'Developers', 'Account'] as const;

export const ARTICLES: Article[] = [
  {
    slug: 'getting-started', group: 'Start here', title: 'Get started in ten minutes',
    summary: 'Create an agent, give it your facts, try it, then put it on your channels.',
    body: <>
      <p>VoiceHub runs AI agents that answer your phone calls, WhatsApp messages and website chat, and hand customers to your team when a person is needed. Here is the shortest path from sign-up to a working agent.</p>
      <ol>
        <li><b>Create an agent.</b> Go to <i>Agents → New agent</i> and pick the <i>Customer service (inbound)</i> template. It fills in a prompt, a greeting and sensible tools. Give it your business name and save.</li>
        <li><b>Give it your facts.</b> Under <i>Knowledge bases</i>, paste your price list, delivery areas, hours and policies, then attach the knowledge base to the agent. It answers from these facts and won’t make things up.</li>
        <li><b>Try it.</b> Open the agent’s <i>Widget</i> page and chat with it in your browser. Adjust the prompt until the answers sound like you.</li>
        <li><b>Put it on a channel.</b> Add the web chat widget to your site, connect WhatsApp, or buy a South African number for calls. See the Channels guides.</li>
        <li><b>Bring in your team.</b> Under <i>Account and team</i>, create invite links so colleagues can answer handovers.</li>
      </ol>
      <Note>Not ready to connect anything? Open <b>Demo</b> in the top bar to explore a full read-only workspace with sample calls, chats, tickets and leads.</Note>
    </>,
  },
  {
    slug: 'agents', group: 'Start here', title: 'Build an agent',
    summary: 'The prompt, the greeting, the model, the voice and when to escalate.',
    body: <>
      <p>An agent is one AI assistant with its own instructions, knowledge and tools. The same agent can answer calls, WhatsApp and web chat; tick the channels it should serve.</p>
      <h2>The settings</h2>
      <dl>
        <dt>System prompt</dt><dd>Who the agent is, what it may help with, its tone, and its limits. Plain sentences work best: “You are the front desk for Gauteng Homeware. Answer questions about delivery, returns and store hours. If you don’t know, say so and offer to pass the customer to the team.”</dd>
        <dt>First message</dt><dd>What the agent says the moment a call connects.</dd>
        <dt>AI provider and model</dt><dd>Groq or OpenAI. Leave the model blank for the provider’s default. If the chosen provider isn’t connected, the agent uses whichever one is.</dd>
        <dt>Cartesia voice ID</dt><dd>The voice used on calls, from your Cartesia voice library.</dd>
        <dt>Escalation SIP URI</dt><dd>Where a call is transferred when the customer needs a person, for example <code>sip:support@yourpbx.co.za</code>.</dd>
        <dt>Escalation trigger phrases</dt><dd>Comma-separated phrases that hand a conversation to your team straight away, such as “speak to a person, cancel my account”.</dd>
      </dl>
      <h2>Keyword replies</h2>
      <p>Under an agent’s <i>Keywords</i>, set exact replies for short messages (for example “HOURS”). A keyword reply is sent instantly, without the AI.</p>
    </>,
  },
  {
    slug: 'agent-quality', group: 'Start here', title: 'Practice questions, history and unanswered questions',
    summary: 'Check answers before a change goes live, undo a bad change, and fill gaps in what agents know.',
    body: <>
      <h2>Practice questions</h2>
      <p>On an agent, open <i>Quality and history</i>. Add the questions customers ask most and the words a good answer must contain, for example “Soweto, R60”. <i>Run</i> asks the agent each one and marks it passed when every phrase is in the answer. Practice runs never use tools, so nothing is booked or sent.</p>
      <h2>Version history</h2>
      <p>Every save of an agent is kept with who saved it. Each version lists what differs from the agent now; <i>Restore</i> puts it back, after saving the current settings, so a restore can be undone too.</p>
      <h2>Unanswered questions</h2>
      <p>When a customer asks something the agent can’t answer from its instructions or knowledge base, the agent notes the question. <i>Unanswered questions</i> lists them, most asked first. Write the answer once and it is added to the agent’s knowledge base, so every agent using it knows from the next message. Dismiss questions that don’t need an answer.</p>
    </>,
  },
  {
    slug: 'knowledge-bases', group: 'Start here', title: 'Knowledge bases',
    summary: 'Give agents your real facts so answers are right.',
    body: <>
      <p>A knowledge base is the reference text an agent answers from: prices, delivery areas, policies, FAQs. Attach one to an agent on the agent’s edit page.</p>
      <ul>
        <li>When OpenAI is connected, VoiceHub splits the text into passages and indexes them, so the agent finds the most relevant passages for each question.</li>
        <li>Without OpenAI, it falls back to keyword matching over the same text. It still works, just less precisely.</li>
        <li>Agents can also search a knowledge base mid-conversation with the built-in <code>search_knowledge_base</code> tool.</li>
      </ul>
      <Note>Write facts plainly and keep one topic per paragraph. “Delivery is free on orders over R500, otherwise R65” beats a long marketing paragraph.</Note>
    </>,
  },
  {
    slug: 'phone-numbers', group: 'Channels', title: 'Phone numbers and calls',
    summary: 'Buy a South African number or bring your own, and point it at an agent.',
    body: <>
      <p>Calls run through Twilio. Speech is turned into text by Deepgram, the reply is written by Groq or OpenAI, and Cartesia speaks it back.</p>
      <h2>Buy a number</h2>
      <p>Under <i>Numbers</i>, search by area code (for example 11 for Johannesburg), pick a number and buy it. VoiceHub sets up the call routing for you; there is nothing to configure in Twilio.</p>
      <h2>Use a number you already have</h2>
      <p>Add it under <i>Add a number manually</i> and assign it to an agent. Point the number’s voice webhook in Twilio at your VoiceHub voice runtime.</p>
      <h2>What each call keeps</h2>
      <p>A transcript, a duration, a cost and an outcome (finished by the agent, or transferred to a person), plus a short AI summary of what the caller wanted and what was done. Review them under <i>Calls</i>, where you can replay a call turn by turn. Closed chats get the same kind of summary.</p>
      <h2>Call recordings</h2>
      <p>Tick <i>Record calls</i> on an agent to record both sides of its calls. Recordings stay at Twilio and play on the call’s page for signed-in members of your workspace only. South African law expects callers to know they’re recorded, so say it in the greeting, for example “This call is recorded for quality.” Recordings are deleted with the call, by your retention setting or a customer’s deletion request.</p>
    </>,
  },
  {
    slug: 'whatsapp', group: 'Channels', title: 'WhatsApp',
    summary: 'Answer customers on your WhatsApp Business number.',
    body: <>
      <p>VoiceHub uses Meta’s WhatsApp Cloud API. Messages to your business number reach the agent assigned to that number.</p>
      <ol>
        <li>In Meta’s developer console, set the webhook URL to <code>https://YOUR-APP/api/whatsapp/webhook</code> and the verify token to the value your administrator set as <code>WHATSAPP_VERIFY_TOKEN</code>.</li>
        <li>Subscribe the webhook to <i>messages</i>.</li>
        <li>In VoiceHub, add your WhatsApp business number under <i>Numbers</i> and assign the agent. Make sure the agent has the WhatsApp channel ticked.</li>
      </ol>
      <Note>Meta only allows free-form replies within 24 hours of the customer’s last message. After that, your team’s reply won’t send until the customer writes again.</Note>
    </>,
  },
  {
    slug: 'web-chat', group: 'Channels', title: 'Web chat widget',
    summary: 'One script tag puts the agent on your website.',
    body: <>
      <p>Open an agent’s <i>Widget</i> page to copy its snippet, then paste it before <code>&lt;/body&gt;</code> on your site:</p>
      <Code>{`<script
  src="https://YOUR-APP/widget.js"
  data-agent-token="AGENT_WIDGET_TOKEN"
  data-api-base="https://YOUR-APP"
  data-color="#0b3b3c"
></script>`}</Code>
      <ul>
        <li><code>data-color</code> sets the widget’s accent colour.</li>
        <li>A visitor’s conversation is kept in their browser, so they can come back to it.</li>
        <li>When a conversation is handed to your team, the widget shows your replies as they arrive.</li>
      </ul>
    </>,
  },
  {
    slug: 'handovers', group: 'Working with customers', title: 'Handovers and the inbox',
    summary: 'When a customer needs a person, the thread waits in Needs a person.',
    body: <>
      <p>A conversation moves to <i>Needs a person</i> and the AI stops replying when:</p>
      <ul>
        <li>the customer uses one of the agent’s escalation trigger phrases;</li>
        <li>the agent decides to hand over (its built-in <code>handoff_to_human</code> tool);</li>
        <li>the AI can’t reply, for example because no AI provider is connected. The customer is told a team member will reply, so nobody is left waiting on an error.</li>
      </ul>
      <p>Open the thread from <i>Conversations</i>, reply, and choose to hand it back to the AI or close it. <i>Saved replies</i> holds answers your team sends often. On calls, the agent transfers to your escalation SIP URI with a summary.</p>
      <h2>Alerts, owners and waiting times</h2>
      <ul>
        <li><b>Alerts.</b> Every handover rings the bell in the top bar for owners, admins and agent managers, and emails those who keep email alerts on. Each person sets that under <i>Hours and alerts</i>.</li>
        <li><b>Assign.</b> On a thread, pick a teammate or <i>Assign to me</i>. <i>Assigned to me</i> in Conversations lists your open threads.</li>
        <li><b>Waiting time.</b> A thread with a person shows how long the customer has waited since their last message. Past the workspace’s response target (15 minutes unless an admin changes it under <i>Hours and alerts</i>) it turns orange and managers get a second alert.</li>
      </ul>
      <h2>After hours</h2>
      <p>When an agent has business hours switched on, outside them, and on the closed days listed under <i>Hours and alerts</i>, calls get the after-hours greeting and aren’t transferred. A chat handover tells the customer when the team is back, for example “tomorrow at 08:00”. Add South Africa’s public holidays for the year with one button.</p>
    </>,
  },
  {
    slug: 'tickets-and-leads', group: 'Working with customers', title: 'Tickets and leads',
    summary: 'Complaints become tickets, interested callers become leads.',
    body: <>
      <p>Agents raise tickets (<code>create_ticket</code>) and save leads (<code>create_lead</code>) while they talk, each linked to its call or conversation.</p>
      <ul>
        <li><b>Tickets</b> move through Open, In progress and Resolved. High-priority and urgent tickets are highlighted on the board.</li>
        <li><b>Leads</b> move through New, Contacted, Qualified, Won and Lost.</li>
      </ul>
      <p>Change a status from the card’s dropdown. Switch to <i>Table</i> for a sortable list.</p>
    </>,
  },
  {
    slug: 'campaigns', group: 'Working with customers', title: 'Campaigns',
    summary: 'Call a list of leads, or give a promotion its own number and measure it.',
    body: <>
      <p>A campaign is either <b>outbound</b>, where an agent calls a list of people, or <b>inbound</b>, where a promotion (a radio ad, flyer or sale) gets a number and every call to it is counted.</p>
      <h2>What both kinds have</h2>
      <ul>
        <li><b>Script and greeting:</b> extra instructions and an opening line just for these calls, on top of the agent’s own.</li>
        <li><b>Outcomes:</b> after each conversation the AI picks one of your outcomes (by default Interested, Call back, Not interested, Wrong number) with a one-line note. The first outcome is the campaign’s goal, and the results show its count and cost per result.</li>
        <li><b>Results:</b> calls, people reached, outcomes, leads captured, minutes and cost, on the campaign’s page.</li>
      </ul>
      <h2>Outbound</h2>
      <ul>
        <li><b>Leads:</b> paste a list or upload a CSV (a header row with name, phone, company, or just name and number per line). South African numbers in any format. Extra columns are kept. Or find leads in Apollo, with your own Apollo key under <i>Apollo</i>, stored encrypted.</li>
        <li><b>Personal calls:</b> use <code>{'{{first_name}}'}</code>, <code>{'{{name}}'}</code>, <code>{'{{company}}'}</code>, <code>{'{{title}}'}</code> or any column of your list in the greeting, script and voicemail.</li>
        <li><b>Voicemail:</b> answering machines are detected. With a voicemail message, it’s left after the beep in a South African voice; without one the call ends. Either way the lead can be tried again.</li>
        <li><b>When and how often:</b> choose calling days and hours (South African time), how many calls at once, how many attempts per lead and how long between them. A campaign finishes by itself when everyone has been reached or tried.</li>
        <li><b>Do not contact:</b> numbers on your list are skipped, and an agent can add a number with <code>mark_do_not_contact</code>.</li>
        <li>Outbound campaigns are on the Business plan and custom plans.</li>
      </ul>
      <h2>Inbound</h2>
      <ul>
        <li>Choose the number, the agent and optional start and end times. While it runs, calls to that number get the campaign’s agent, greeting and script; outside those times the number goes back to its usual agent.</li>
        <li>One inbound campaign runs on a number at a time. Inbound campaigns work on every plan.</li>
      </ul>
      <Note>When you create an outbound campaign you confirm you may contact these people. That record helps, but it doesn’t replace checking your outreach against POPIA with your legal advisor.</Note>
    </>,
  },
  {
    slug: 'tools-and-webhooks', group: 'Developers', title: 'Tools and webhooks',
    summary: 'Let agents call your own systems, securely.',
    body: <>
      <p>A tool is an action the agent can take mid-conversation. Add tools under an agent’s <i>Tools</i>. There are three kinds:</p>
      <dl>
        <dt>Built-in</dt><dd><code>create_ticket</code>, <code>create_lead</code>, <code>handoff_to_human</code>, <code>mark_do_not_contact</code>, and with a connected shop or calendar <code>lookup_order</code>, <code>check_availability</code> and <code>book_appointment</code>.</dd>
        <dt>Static</dt><dd>Returns a fixed JSON answer you write.</dd>
        <dt>Webhook</dt><dd>Posts to your URL and passes your JSON response back to the agent.</dd>
      </dl>
      <h2>What VoiceHub sends</h2>
      <Code>{`POST https://your-server.example/tools
Content-Type: application/json
X-VoiceHub-Tool-Signature: <hex HMAC-SHA256 of the raw body>

{ "tool": "check_order", "arguments": { "order": "2281" },
  "account_id": "…", "call_sid": "…" }`}</Code>
      <p>Requests time out after 5 seconds and are retried up to three times. Reply with JSON; whatever you return is what the agent sees.</p>
      <h2>Verify the signature</h2>
      <p>Each agent has its own secret, shown on its <i>Tools</i> page. Check every request before trusting it:</p>
      <Code>{`import crypto from 'node:crypto';

function isFromVoiceHub(rawBody, signature, secret) {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(signature ?? '');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}`}</Code>
    </>,
  },
  {
    slug: 'api', group: 'Developers', title: 'API and event webhooks',
    summary: 'Read and create records from your own systems, and get told when things happen.',
    body: <>
      <p>An owner or admin creates keys and webhooks under <i>Developers</i>. A key is shown once; keep it in your server’s secrets, never in a browser or app.</p>
      <h2>Authentication</h2>
      <Code>{`curl https://voicehub-nu.vercel.app/api/v1/tickets \\
  -H "Authorization: Bearer vh_live_…"`}</Code>
      <p>Each key can make 120 requests a minute. Errors come back as <code>{`{ "error": "…" }`}</code> with a 4xx status.</p>
      <h2>Endpoints</h2>
      <dl>
        <dt><code>GET /api/v1/conversations</code></dt><dd>WhatsApp and web chat threads with their messages, newest first.</dd>
        <dt><code>GET /api/v1/calls</code></dt><dd>Calls with numbers, duration, cost and whether they were escalated.</dd>
        <dt><code>GET /api/v1/tickets</code> · <code>POST /api/v1/tickets</code></dt><dd>Create with <code>subject</code> (required), <code>description</code>, <code>name</code>, <code>phone</code> and <code>priority</code> (low, normal, high, urgent).</dd>
        <dt><code>GET /api/v1/leads</code> · <code>POST /api/v1/leads</code></dt><dd>Create with <code>name</code> or <code>phone</code>, plus <code>stage</code> and <code>notes</code>.</dd>
      </dl>
      <p>Lists return up to 50 rows (<code>?limit=</code> up to 100). For the next page pass the <code>next_before</code> value back as <code>?before=</code>.</p>
      <Code>{`{ "data": [ { "id": "…", "subject": "Parcel not delivered", "status": "open", … } ],
  "next_before": "clx…" }`}</Code>
      <h2>Event webhooks</h2>
      <p>Add an https address and pick events: <code>conversation.handed_over</code>, <code>ticket.created</code>, <code>ticket.updated</code>, <code>lead.created</code>, <code>lead.updated</code> and <code>call.ended</code>. Each delivery is a POST:</p>
      <Code>{`POST https://your-server.example/voicehub-events
X-VoiceHub-Event: ticket.created
X-VoiceHub-Delivery: <delivery id>
X-VoiceHub-Signature: <hex HMAC-SHA256 of the raw body with the webhook's secret>

{ "id": "…", "event": "ticket.created", "created_at": "2026-12-05T09:30:00.000Z",
  "data": { "ticket_id": "…", "subject": "Parcel not delivered" } }`}</Code>
      <p>Answer with any 2xx within five seconds. Otherwise we retry after 1, 5, 15, 60 and 240 minutes, then mark it failed; you can retry it by hand from the delivery log. Verify the signature the same way as for tools, using the webhook’s own secret. <i>Send test</i> posts a sample event straight away.</p>
    </>,
  },
  {
    slug: 'email-inbox', group: 'Channels', title: 'Email inbox and customer history',
    summary: 'Answer customer emails beside WhatsApp and web chat, and see everything with one customer in one place.',
    body: <>
      <h2>Set up the inbox</h2>
      <ol>
        <li>Under <i>Email inbox</i>, choose the agent that owns email and create your inbox address.</li>
        <li>In your email provider, forward your support address to it.</li>
        <li>Send a test email. It appears under <i>Conversations</i>.</li>
      </ol>
      <p>With <i>Let the agent answer emails</i> on, the agent replies using its knowledge base and hands over like it does on chat. Off, every email goes straight to <i>Needs a person</i>. Your team’s replies go out as normal emails in the customer’s thread. Out-of-office replies and bulk mail are ignored.</p>
      <h2>Customer history</h2>
      <p><i>Customers</i> finds anyone by phone number or email and lists their calls, WhatsApp and email conversations, tickets and leads, newest first, with call and chat summaries. Open it from any conversation or call with <i>Customer history</i>.</p>
    </>,
  },
  {
    slug: 'integrations', group: 'Channels', title: 'Shop orders, bookings, languages and templates',
    summary: 'Order lookups from Shopify or WooCommerce, Google Calendar bookings, South African languages and WhatsApp templates.',
    body: <>
      <h2>Order lookups</h2>
      <p>Under <i>Integrations</i>, connect a Shopify shop (an Admin API token with <code>read_orders</code>) or a WooCommerce shop (a REST API key with Read access). Then open an agent’s <i>Tools</i> and add <i>Look up an order</i>. Anyone with an order number hears its status; items and tracking are shared only after the customer gives the email or phone number on the order.</p>
      <h2>Bookings</h2>
      <p>Connect Google Calendar under <i>Integrations</i> and set the appointment length, hours and days. Add <i>Check free appointment times</i> and <i>Book an appointment</i> to an agent. It offers times that are free in your calendar and adds the booking with the customer’s name and number.</p>
      <h2>Languages</h2>
      <p>Each agent has a main language: English, isiZulu, isiXhosa, Afrikaans, Sepedi, Setswana, Sesotho, Xitsonga, siSwati, Tshivenda or isiNdebele. On WhatsApp and web chat it can reply in whatever language the customer writes in. Calls use the agent’s language, and callers’ speech is currently transcribed as English, so test a call before choosing another language for a phone agent.</p>
      <h2>WhatsApp templates</h2>
      <p>Meta allows free replies for 24 hours after a customer’s last message. After that, the conversation shows your approved templates instead of the reply box: pick one, fill its blanks, check the preview and send. Templates are created and approved in Meta’s WhatsApp Manager.</p>
    </>,
  },
  {
    slug: 'team-and-roles', group: 'Account', title: 'Team and roles',
    summary: 'Invite colleagues and decide what each person can do.',
    body: <>
      <dl>
        <dt>Owner</dt><dd>Everything, including billing, owner access and deleting the workspace.</dd>
        <dt>Admin</dt><dd>Everything except owner access: team, billing, settings.</dd>
        <dt>Agent manager</dt><dd>Builds agents, answers conversations, runs campaigns.</dd>
        <dt>Viewer</dt><dd>Reads everything, changes nothing.</dd>
      </dl>
      <h2>Invite someone</h2>
      <p>Under <i>Account and team</i>, pick a role and create an invite link. Anyone with the link can join for seven days, so send it only to the person you mean. They sign in, or create a login, and join.</p>
      <h2>Forgotten passwords</h2>
      <p>People can reset their own password from the sign-in page when email is switched on. An owner or admin can also create a one-time reset link for a teammate from the team list; it works for two hours.</p>
      <p>Role changes and removals take effect immediately.</p>
    </>,
  },
  {
    slug: 'agencies', group: 'Account', title: 'Agencies and resellers',
    summary: 'Run VoiceHub for several businesses from one login.',
    body: <>
      <p>An owner turns on agency mode under <i>Agency</i>. Your workspace stays as it is and gains a client list.</p>
      <ul>
        <li><b>Add a client</b> with its business name. It gets its own workspace on a free trial, with its own agents, numbers, conversations and bill. Your agency’s owners and admins join it automatically.</li>
        <li><b>See every client at a glance:</b> plan, agents, numbers, conversations, calls and minutes over the last 30 days, and how many customers are waiting for a person.</li>
        <li><b>Open</b> switches you into the client’s workspace; the workspace picker in the sidebar switches back.</li>
        <li>Invite the client’s own staff from their workspace under <i>Account and team</i>.</li>
      </ul>
      <p>Custom pricing or white-label billing for resellers is set up with our team: email <a href="mailto:hello@nzimasolutions.co.za">hello@nzimasolutions.co.za</a>.</p>
    </>,
  },
  {
    slug: 'billing', group: 'Account', title: 'Plans and billing',
    summary: 'Monthly plans, pay as you go and custom plans, in Rand.',
    body: <>
      <p>New workspaces start on a free trial. Choose a plan under <i>Billing</i>; payment is a monthly PayFast subscription.</p>
      <ul>
        <li><b>Starter</b> R499 a month, 800 call minutes.</li>
        <li><b>Growth</b> R1,499 a month, 2,500 call minutes, adds WhatsApp.</li>
        <li><b>Business</b> R4,999 a month, 9,000 call minutes.</li>
        <li>Minutes past your allowance are R0.58 a minute.</li>
        <li><b>Pay as you go</b> R0.69 a call minute, no monthly fee. Buy credit by card (R100, R250, R500 or R1,000); each answered call is deducted as it ends. Admins are alerted below R50, and at R0 calls aren’t answered until you top up. WhatsApp and web chat keep working.</li>
        <li><b>Custom</b> plans for call centres and high volumes: ask from <i>Billing</i>, we agree a rate, and you’re invoiced monthly for the minutes used, paid by EFT.</li>
      </ul>
      <p>Your plan activates as soon as PayFast confirms the payment, usually within a minute. Only an owner or admin can change the plan.</p>
      <h2>What each plan includes</h2>
      <ul>
        <li><b>Starter:</b> one agent and one number; calls and web chat.</li>
        <li><b>Growth</b> (and the free trial): three agents, three numbers, WhatsApp.</li>
        <li><b>Business:</b> unlimited agents and numbers, WhatsApp and outbound campaigns.</li>
      </ul>
      <h2>Usage, invoices, changes and cancelling</h2>
      <ul>
        <li><i>Billing</i> shows this month’s call minutes against your allowance. Owners and admins are alerted once at 80%.</li>
        <li>Every payment PayFast confirms creates an invoice you can open, print or save as a PDF.</li>
        <li>To upgrade or downgrade, choose the other plan. It starts that day at its full price and the old subscription is stopped, so you’re never charged for both.</li>
        <li><i>Cancel plan</i> stops future payments at PayFast straight away. Everything keeps working until the end of the month you paid for.</li>
        <li>If a payment fails, owners and admins are told and the plan shows <i>Payment due</i>.</li>
      </ul>
    </>,
  },
  {
    slug: 'security-and-privacy', group: 'Account', title: 'Security and privacy',
    summary: 'Where your data lives, who can see it, and how to remove it.',
    body: <>
      <ul>
        <li>Data is stored in a Supabase Postgres database in the EU (Ireland), encrypted at rest, and served over HTTPS only.</li>
        <li>Each workspace sees only its own data; every query is scoped to the workspace.</li>
        <li>Passwords are hashed with bcrypt. Apollo keys are encrypted with AES-256-GCM.</li>
        <li>Webhooks in both directions are signed (HMAC-SHA256) and checked with constant-time comparison. PayFast payment notices are verified three ways before a plan changes.</li>
        <li>The activity log records sign-in changes, team changes and handovers. Owners and admins can download it as a CSV under <i>Privacy and data</i>.</li>
      </ul>
      <h2>Two-step sign-in</h2>
      <p>Under <i>Account → Two-step sign-in</i>, scan the QR code with an authenticator app and type its code. From then on, signing in asks for a code after your password. Keep the ten recovery codes you’re given somewhere safe; each works once if you lose your phone.</p>
      <h2>Confirming your email</h2>
      <p>New logins get a link to confirm their address, so alerts and password resets reach the right person. Until then a bar at the top of the dashboard offers to send it again.</p>
      <h2>Customer requests under POPIA</h2>
      <ul>
        <li><b>How long records are kept.</b> Under <i>Privacy and data</i>, choose to delete calls, recordings and conversations after 30 days to two years. Threads waiting for a person are never removed.</li>
        <li><b>A customer asks what you hold.</b> Enter their number and download everything about them as a file.</li>
        <li><b>A customer asks you to delete it.</b> Enter their number twice to remove their conversations, calls, recordings, leads and tickets permanently.</li>
      </ul>
      <p>An owner can delete the workspace under <i>Account and team</i>; that removes its agents, numbers, calls, conversations, tickets, leads and campaigns permanently. See the <a href="/privacy">privacy policy</a> for how personal information is handled under POPIA.</p>
    </>,
  },
  {
    slug: 'troubleshooting', group: 'Account', title: 'Troubleshooting',
    summary: 'Fixes for the problems people hit most.',
    body: <>
      <dl>
        <dt>The agent replies “I’m passing you to one of our team members”</dt><dd>No AI provider is connected, or the provider is down. The conversation is waiting under <i>Needs a person</i>. Ask your administrator to check <i>Setup</i>.</dd>
        <dt>Calls don’t connect</dt><dd>Check <i>Setup</i>: the voice runtime must show as reachable, and the number must be assigned to an agent with the Voice channel ticked.</dd>
        <dt>WhatsApp replies don’t send</dt><dd>Usually Meta’s 24-hour window has closed. The customer has to message first.</dd>
        <dt>My plan didn’t update after paying</dt><dd>PayFast confirms within a minute or two. If it hasn’t after ten minutes, email us with the time you paid.</dd>
        <dt>I can’t see a page my colleague can</dt><dd>Your role limits what you can change. An owner or admin can change it under <i>Account and team</i>.</dd>
      </dl>
      <p>Still stuck? Email <a href="mailto:hello@nzimasolutions.co.za">hello@nzimasolutions.co.za</a> and a person will reply.</p>
    </>,
  },
];

export const findArticle = (slug: string) => ARTICLES.find((a) => a.slug === slug);
