import Link from 'next/link';
import { ArrowLeft, Sparkle } from '@phosphor-icons/react/dist/ssr';
import { Bars } from '@/components/motion';
import { CALL_LINES, CHAT_THREADS } from './scenarios';

const sections = ['Overview', 'Conversations', 'Calls', 'Tickets', 'Agents', 'Leads', 'Activity'] as const;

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

const handovers = CHAT_THREADS.filter((thread) => thread.status === 'HUMAN').length;
const traffic = Array.from({ length: 30 }, (_, day) => (day % 7 < 5 ? 3 + (day * 7) % 5 : day % 3));
const previewRows = { Tickets: tickets, Agents: agents, Leads: leads, Activity: activity };

export default function DemoPage({ searchParams }: { searchParams: { view?: string } }) {
  const section = sections.find((name) => name.toLowerCase() === searchParams.view) ?? 'Overview';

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
        {sections.map((name) => (
          <Link
            key={name}
            href={name === 'Overview' ? '/dashboard/demo' : `/dashboard/demo?view=${name.toLowerCase()}`}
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
        {section === 'Overview' ? (
          <div className="space-y-6 p-5">
            <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {[
                ['Calls in the last 30 days', traffic.reduce((total, count) => total + count, 0)],
                ['Sample conversations', CHAT_THREADS.length],
                ['Waiting for a person', handovers],
                ['Agents', agents.length],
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
          </div>
        ) : section === 'Conversations' ? (
          <div className="divide-y divide-line">
            {CHAT_THREADS.map((thread) => (
              <Transcript
                key={thread.text[0]}
                title={thread.text[0]}
                label={`${thread.channel === 'WHATSAPP' ? 'WhatsApp' : 'Web chat'} · ${{ HUMAN: 'Waiting for a person', AI: 'With agent', CLOSED: 'Closed' }[thread.status]}`}
                turns={thread.text}
                reason={thread.reason}
              />
            ))}
          </div>
        ) : section === 'Calls' ? (
          <div className="divide-y divide-line">
            {CALL_LINES.map((turns, index) => (
              <Transcript key={turns[0]} title={turns[0]} label={`Front desk agent · ${index + 2} min`} turns={turns.filter(Boolean)} />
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
