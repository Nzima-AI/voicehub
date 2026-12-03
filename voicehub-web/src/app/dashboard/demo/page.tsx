import Link from 'next/link';
import { ArrowLeft, Sparkle } from '@phosphor-icons/react/dist/ssr';
import { Bars } from '@/components/motion';
import { CALL_LINES, CHAT_THREADS } from './scenarios';
import { demoHref, demoSections, demoView } from './navigation';


const agents = [
  { title: 'Front desk agent', detail: 'Answers questions about delivery, returns and store hours.', label: 'Voice · WhatsApp · Web chat' },
  { title: 'Sales caller', detail: 'Follows up on promotions and records interested customers.', label: 'Voice' },
];

const tickets = [
  { title: 'Refund for a double charge', detail: 'Two payments of R1,240 were recorded for one order.', label: 'High priority · Open' },
  ...CHAT_THREADS.filter((thread) => thread.reason).map((thread) => ({
    title: thread.reason!, detail: thread.text[0], label: 'Awaiting a reply',
  })),
];

const leads = [
  { title: 'Lerato Dlamini', detail: 'Wants a quote for three units.', label: 'Qualified' },
  { title: 'Kagiso Molefe', detail: 'Interested in the spring promotion.', label: 'Contacted' },
  { title: 'Zanele Mthembu', detail: 'Asked about accounts on 30-day terms.', label: 'New' },
];

const activity = [
  { title: 'Front desk agent handed over a conversation', detail: 'Customer requested help cancelling order 2264.', label: '09:42' },
  { title: 'Support replied to a customer', detail: 'Confirmed that a copy of the invoice was sent.', label: '09:21' },
  { title: 'Sales caller was updated', detail: 'Updated the greeting for the spring promotion.', label: '08:55' },
];

const customers = ['Thandi Mokoena', 'Pieter van Wyk', 'Ayesha Patel', 'Lerato Dlamini', 'Johan Botha', 'Nomsa Khumalo', 'Kagiso Molefe'];
const dateLabel = new Intl.DateTimeFormat('en-ZA', {
  timeZone: 'Africa/Johannesburg', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

const previewRows = {
  Tickets: tickets,
  Agents: agents,
  'Knowledge bases': [
    { title: 'Store policies and delivery', detail: 'Gauteng delivery runs on weekdays. Free delivery on orders over R500, otherwise R65. Return unused items within 30 days with the receipt.', label: 'Front desk agent' },
    { title: 'Business hours and payments', detail: 'Weekdays 08:00–17:00 and Saturdays 08:00–13:00. Accepts card, EFT and SnapScan.', label: 'Front desk agent' },
  ],
  Numbers: [
    { title: 'Store support line', detail: '+27 00 000 0101', label: 'Front desk agent · Inbound' },
    { title: 'Sales line', detail: '+27 00 000 0102', label: 'Sales caller · Outbound' },
  ],
  Campaigns: [
    { title: 'Spring promotion follow-up', detail: '42 leads contacted · 11 requested a quote', label: 'Sales caller · Completed' },
    { title: 'Trade account callbacks', detail: '18 leads queued for a callback about opening a trade account', label: 'Sales caller · Draft' },
  ],
  Leads: leads,
  Activity: activity,
  'Saved replies': [
    { title: 'Delivery estimate', detail: 'Standard deliveries arrive within three working days. Send us your order number and we can check its progress.', label: 'Delivery' },
    { title: 'Refund in progress', detail: 'Once approved, your refund will appear on the original payment method within five to seven working days.', label: 'Returns' },
  ],
};

function demoRecords() {
  const now = Date.now();
  const day = 86_400_000;
  const dailyCalls = Array.from({ length: 30 }, (_, offset) =>
    Array.from({ length: offset % 7 < 5 ? 3 + (offset * 7) % 5 : offset % 3 }, (_, number) => {
      const index = offset * 7 + number;
      const scenario = CALL_LINES[(offset + number) % CALL_LINES.length];
      return {
        id: index,
        date: new Date(now - offset * day - (number + 1) * 1_800_000),
        customer: customers[index % customers.length],
        agent: agents[index % 6 === 0 ? 1 : 0].title,
        minutes: 2 + index % 7,
        outcome: scenario === CALL_LINES[4] ? 'Transferred' : 'Completed',
        turns: scenario.filter(Boolean),
      };
    })
  );
  const chats = Array.from({ length: 28 }, (_, index) => ({
    ...CHAT_THREADS[index % CHAT_THREADS.length],
    id: index,
    customer: customers[(index + Math.floor(index / customers.length)) % customers.length],
    date: new Date(now - (index + 1) * 4_800_000),
  }));
  return { calls: dailyCalls.flat(), traffic: dailyCalls.map((calls) => calls.length).reverse(), chats };
}

export default function DemoPage({ searchParams }: { searchParams: { view?: string } }) {
  const section = demoSections.find((name) => demoView(name) === searchParams.view) ?? 'Overview';
  const { calls, traffic, chats } = demoRecords();
  const waiting = chats.filter((thread) => thread.status === 'HUMAN');
  const transfers = calls.filter((call) => call.outcome === 'Transferred').length;

  return (
    <div className="space-y-6">
      <section className="rounded-[24px] bg-teal-950 px-6 py-7 text-white sm:px-9">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-sm text-orange-500"><Sparkle size={18} />Read-only sample workspace</p>
            <h1 className="mt-2 text-3xl font-medium">VoiceHub demo</h1>
            <p className="mt-2 text-sm text-white/75">Explore a fictional Gauteng homeware store’s support desk.</p>
          </div>
          <Link href="/dashboard" className="btn h-10 bg-white text-teal-950"><ArrowLeft size={16} />Exit demo</Link>
        </div>
      </section>

      <nav aria-label="Demo sections" className="flex flex-wrap gap-2">
        {demoSections.map((name) => (
          <Link
            key={name}
            href={demoHref(name)}
            scroll={false}
            aria-current={section === name ? 'page' : undefined}
            className={section === name ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
          >
            {name}
          </Link>
        ))}
      </nav>

      <section className="panel overflow-hidden" aria-labelledby="demo-section">
        <div className="panel-head"><h2 id="demo-section" className="panel-title">{section}</h2></div>
        {section === 'Overview' || section === 'Analytics' ? (
          <div className="space-y-6 p-5">
            <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {[
                ['Calls in the last 30 days', calls.length],
                ['Conversations', chats.length],
                ['Waiting for a person', waiting.length],
                section === 'Analytics' ? ['Calls transferred', transfers] : ['Agents', agents.length],
              ].map(([label, count]) => (
                <div key={label} className="rounded-xl bg-canvas p-4">
                  <dt className="text-sm text-ink-muted">{label}</dt>
                  <dd className="mt-1 text-2xl font-medium tabular-nums">{count}</dd>
                </div>
              ))}
            </dl>
            <div>
              <p className="mb-2 text-sm text-ink-muted">Daily call volume, last 30 days</p>
              <Bars data={traffic} labels={traffic.map((_, index) => `Day ${index + 1}`)} />
            </div>
            {section === 'Overview' && (
              <div className="border-t border-line pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-medium">Waiting for a person</h3>
                  <Link href={demoHref('Conversations')} className="link text-sm">Open conversations</Link>
                </div>
                {waiting.slice(0, 3).map((thread) => (
                  <p key={thread.id} className="mt-2 text-sm text-ink-muted">{thread.customer} · {thread.reason}</p>
                ))}
              </div>
            )}
          </div>
        ) : section === 'Conversations' ? (
          <div className="divide-y divide-line">
            {chats.map((thread) => (
              <Transcript
                key={thread.id}
                title={thread.customer}
                label={`${thread.channel === 'WHATSAPP' ? 'WhatsApp' : 'Web chat'} · ${{ HUMAN: 'Waiting for a person', AI: 'With agent', CLOSED: 'Closed' }[thread.status]} · ${dateLabel.format(thread.date)}`}
                turns={thread.text}
                reason={thread.reason}
              />
            ))}
          </div>
        ) : section === 'Calls' ? (
          <div className="divide-y divide-line">
            {calls.map((call) => (
              <Transcript
                key={call.id}
                title={call.customer}
                label={`${dateLabel.format(call.date)} · ${call.agent} · ${call.minutes} min · R${(call.minutes * 0.98).toFixed(2)} · ${call.outcome}`}
                turns={call.turns}
              />
            ))}
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {previewRows[section].map(({ title, detail, label }) => (
              <li key={title} className="flex flex-wrap items-start justify-between gap-2 px-5 py-4">
                <div><div className="font-medium">{title}</div><p className="mt-1 text-sm text-ink-muted">{detail}</p></div>
                <span className="text-sm text-ink-muted">{label}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Transcript({ title, label, turns, reason }: { title: string; label: string; turns: string[]; reason?: string }) {
  return (
    <details className="px-5 py-4">
      <summary className="cursor-pointer rounded font-medium">
        {title}<span className="ml-2 text-sm font-normal text-ink-muted">{label}</span>
      </summary>
      {reason && <p className="mt-3 text-sm text-ink-muted">Handover reason: {reason}</p>}
      <ol className="mt-3 space-y-2 rounded-xl bg-canvas p-4 text-sm">
        {turns.map((turn, index) => (
          <li key={index}><span className="font-medium">{index % 2 === 0 ? 'Customer' : 'Agent'}:</span> {turn}</li>
        ))}
      </ol>
    </details>
  );
}
