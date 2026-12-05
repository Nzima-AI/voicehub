import Link from 'next/link';
import HandoverCard from '@/components/insights/HandoverCard';
import { Activity, ArrowUpRight, BookOpenText, ChatsCircle, ChartLineUp, PhoneCall, Robot, WhatsappLogo } from '@phosphor-icons/react/dist/ssr';
import TrafficChart from '@/components/insights/TrafficChart';
import { ActivityHeatmap, ChannelMix } from '@/components/insights/Breakdowns';
import InteractionDesk from '@/components/insights/InteractionDesk';
import StageBoard from '@/components/insights/StageBoard';
import BoardCard from '@/components/insights/BoardCard';
import LibraryCard from '@/components/insights/LibraryCard';
import { interactionSeries, rangeStart } from '@/lib/interactionSeries';
import { CALL_LINES, CHAT_THREADS, SALES_LINE } from './scenarios';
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

/** What each library card is, and where its corner arrow leads in the preview. */
const LIBRARY = {
  Agents: { icon: Robot, kind: 'Agent', next: 'Calls' },
  'Knowledge bases': { icon: BookOpenText, kind: 'Knowledge base', next: 'Agents' },
  Numbers: { icon: PhoneCall, kind: 'Phone number', next: 'Calls' },
  Campaigns: { icon: ChartLineUp, kind: 'Campaign', next: 'Leads' },
  'Saved replies': { icon: ChatsCircle, kind: 'Saved reply', next: 'Conversations' },
  Activity: { icon: Activity, kind: 'Activity', next: null },
} as const;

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
  const today = rangeStart(new Date(now), 1).getTime();
  const dailyCalls = Array.from({ length: 30 }, (_, offset) =>
    Array.from({ length: offset % 7 < 5 ? 3 + (offset * 7) % 5 : offset % 3 }, (_, number) => {
      const index = offset * 7 + number;
      const sales = index % 6 === 0;
      const scenario = sales ? SALES_LINE : CALL_LINES[(offset + number) % CALL_LINES.length];
      return {
        id: index,
        date: new Date(offset === 0
          ? today + (now - today) * (1 - (number + 1) / 8)
          : today - offset * day + ((17 - number + offset % 3) * 60 + (index * 17) % 60) * 60_000),
        customer: customers[index % customers.length],
        agent: agents[sales ? 1 : 0].title,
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
    date: new Date(index < 3
      ? today + (now - today) * (1 - (index + 1) / 8)
      : today - Math.floor((index - 1) * 1.08) * day + (9 + index % 10) * 3_600_000),
  }));
  const calls = dailyCalls.flat();
  const interactionDates = [...calls, ...chats].map((record) => record.date);
  const traffic = interactionSeries(rangeStart(new Date(now), 30), 30, calls.map((call) => call.date), chats.map((chat) => chat.date));
  return { calls, traffic, chats, interactionDates };
}

const chatStatus = { HUMAN: 'Needs a person', AI: 'With agent', CLOSED: 'Closed' } as const;

export default function DemoPage({ searchParams }: { searchParams: { view?: string; record?: string } }) {
  const section = demoSections.find((name) => demoView(name) === searchParams.view) ?? 'Overview';
  const { calls, traffic, chats, interactionDates } = demoRecords();
  const waiting = chats.filter((thread) => thread.status === 'HUMAN');
  const transfers = calls.filter((call) => call.outcome === 'Transferred').length;
  const channels = [
    { label: 'Voice', total: calls.length },
    { label: 'WhatsApp', total: chats.filter((chat) => chat.channel === 'WHATSAPP').length },
    { label: 'Web chat', total: chats.filter((chat) => chat.channel === 'WEBCHAT').length },
  ];
  const dashboard = section === 'Overview' || section === 'Analytics';
  const overview = section === 'Overview';
  const metrics = [
    { label: 'Voice calls', value: calls.length, caption: `${transfers} transferred`, to: 'Calls' },
    { label: 'Chat conversations', value: chats.length, caption: 'WhatsApp and web chat', to: 'Conversations' },
    { label: 'Awaiting handover', value: waiting.length, caption: 'Needs a person', to: 'Conversations' },
    { label: 'Active agents', value: agents.length, caption: 'Front desk and sales', to: 'Agents' },
  ];

  return (
    <div className="space-y-5">
      <header className={`vh-page-heading ${overview ? 'vh-overview-heading' : ''}`}>
        <div>
          <h1>{section === 'Overview' ? 'Operations overview' : section}</h1>
          {dashboard && <p>{section === 'Overview' ? 'Call, chat and handover activity in one place.' : section === 'Analytics' ? 'Interaction volume, channel mix and demand patterns.' : null}</p>}
        </div>
        {section === 'Overview' && <Link href={demoHref('Analytics')} className="btn-ghost"><ChartLineUp size={17} />View analytics<ArrowUpRight size={14} /></Link>}
        {section !== 'Overview' && <Link href={demoHref('Overview')} className="btn-ghost">Overview<ArrowUpRight size={14} /></Link>}
      </header>

      {dashboard ? <>
        <div className="vh-metrics">
          {metrics.map(({ label, value, caption, to }) => (
            <Link className="vh-metric" href={demoHref(to)} key={label}>
              <span>{label}</span><strong>{value}</strong><small>{caption}</small>
            </Link>
          ))}
        </div>
        <div className="vh-analytics-grid">
          <TrafficChart days={traffic} />
          {overview ? <HandoverCard
            count={waiting.length}
            inboxHref={demoHref('Conversations')}
            longestWait={waiting.length ? waitLabel(Math.min(...waiting.map((t) => t.date.getTime()))) : null}
            waiting={waiting.filter((thread, i) => waiting.findIndex((t) => t.reason === thread.reason) === i).map((thread) => ({
              id: String(thread.id), name: thread.customer, reason: thread.reason ?? 'Handed over', channel: thread.channel,
              initials: thread.customer.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase(),
              href: `${demoHref('Conversations')}&record=${thread.id}`,
            }))}
          /> : <ChannelMix channels={channels} />}
        </div>
        <div className="vh-analytics-grid">
          <ActivityHeatmap dates={interactionDates} />
          {overview ? <ChannelMix channels={channels} /> : <section className="vh-surface p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3"><h2>Agent workload</h2>
              <Link href={demoHref('Agents')} className="link text-sm">Open agents</Link>
            </div>
            <ul className="mt-5 space-y-5">{agents.map((agent, i) => {
              const count = calls.filter((call) => call.agent === agent.title).length + (i === 0 ? chats.length : 0);
              return <li key={agent.title}>
                <div className="flex justify-between gap-2 text-sm"><strong>{agent.title}</strong><span className="tabular-nums">{count}</span></div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-canvas"><div className="h-full rounded-full bg-teal-900" style={{ width: `${100 * count / (calls.length + chats.length)}%` }} /></div>
              </li>;
            })}</ul>
          </section>}
        </div>
      </> : section === 'Conversations' || section === 'Calls' ? (
        <InteractionDesk key={`${section}-${searchParams.record ?? ''}`} kind={section}
          initialSelection={section === 'Conversations' && chats.some((chat) => String(chat.id) === searchParams.record) ? Number(searchParams.record) : undefined} records={section === 'Conversations'
          ? chats.map((chat) => ({
            id: chat.id, customer: chat.customer, date: dateLabel.format(chat.date), at: chat.date.toISOString(), channel: chat.channel === 'WHATSAPP' ? 'WhatsApp' : 'Web chat',
            status: chatStatus[chat.status], agent: agents[0].title, reason: chat.reason,
            turns: chat.text.map((text, i) => ({ text, speaker: i % 2 === 0 ? 'Customer' : 'Agent' })),
          }))
          : calls.map((call) => ({
            id: call.id, customer: call.customer, date: dateLabel.format(call.date), at: call.date.toISOString(), channel: 'Voice', status: call.outcome, agent: call.agent,
            turns: call.turns.map((text, i) => ({ text, speaker: i % 2 === 0 ? 'Customer' : 'Agent' })),
            facts: [{ label: 'Duration', value: `${call.minutes} min` }, { label: 'Cost', value: `R${(call.minutes * 0.98).toFixed(2)}` }, { label: 'Agent', value: call.agent }],
          }))} />
      ) : section === 'Leads' || section === 'Tickets' ? (
        <StageBoard columns={(section === 'Leads' ? ['New', 'Contacted', 'Qualified'] : ['High priority · Open', 'Awaiting a reply']).map((title) => ({
          title,
          cards: previewRows[section].filter((record) => record.label === title).map((record, i) => ({
            id: record.title,
            content: section === 'Tickets'
              ? <BoardCard person={customers[(i * 3 + 1) % customers.length]} detail="WhatsApp" icon={WhatsappLogo} title={record.title}
                  meta={record.label} description={record.detail} href={demoHref('Conversations')} highlight={record.label.startsWith('High')}
                  status={<span className="vh-bcard-pill">{record.label.startsWith('High') ? 'Open' : 'Awaiting a reply'}</span>} />
              : <BoardCard person={record.title} detail="Sales caller" icon={PhoneCall} title={record.detail}
                  meta={record.label} href={demoHref('Calls')} highlight={record.label === 'Qualified'}
                  status={<span className="vh-bcard-pill">{record.label}</span>} />,
          })),
        }))} />
      ) : (
        <div className="vh-library">
          {previewRows[section].map(({ title, detail, label }) => {
            const card = LIBRARY[section as keyof typeof LIBRARY] ?? LIBRARY.Activity;
            return <LibraryCard key={title} icon={card.icon} title={title} kind={card.kind} description={detail}
              href={card.next ? demoHref(card.next) : null} pill={<span className="vh-bcard-pill">{label}</span>} />;
          })}
        </div>
      )}
    </div>
  );
}

/** "23 min", "2 h" or "3 days": how long the first customer in line has waited. */
function waitLabel(since: number) {
  const m = Math.max(1, Math.round((Date.now() - since) / 60_000));
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.round(m / 60)} h`;
  const d = Math.round(m / 1440);
  return `${d} ${d === 1 ? 'day' : 'days'}`;
}
