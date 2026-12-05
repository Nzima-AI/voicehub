import Link from 'next/link';
import TabLink from '@/components/TabLink';
import { CalendarBlank } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { CountUp } from '@/components/motion';
import TrafficChart from '@/components/insights/TrafficChart';
import { ActivityHeatmap, ChannelMix } from '@/components/insights/Breakdowns';

import { interactionSeries, rangeStart } from '@/lib/interactionSeries';
const RANGES = { '7': 7, '30': 30, '90': 90 } as const;

/** When customers get in touch, how each channel and agent does, over a chosen range. */
export default async function AnalyticsPage({ searchParams }: { searchParams: { range?: string } }) {
  const { accountId } = await getWorkspace();
  const rangeKey = Object.prototype.hasOwnProperty.call(RANGES, searchParams.range ?? '30') ? (searchParams.range ?? '30') : '30';
  const days = RANGES[rangeKey as keyof typeof RANGES];
  const since = rangeStart(new Date(), days);

  const [calls, chats, agents] = await Promise.all([
    db.call.findMany({ where: { accountId, createdAt: { gte: since } }, select: { createdAt: true, agentId: true, durationMin: true, escalated: true, costBreakdown: true } }),
    db.conversation.findMany({ where: { accountId, createdAt: { gte: since } }, select: { createdAt: true, agentId: true, channel: true, handedOffAt: true } }),
    db.agent.findMany({ where: { accountId }, select: { id: true, name: true } }),
  ]);

  const whatsapp = chats.filter((c) => c.channel === 'WHATSAPP');
  const webchat = chats.filter((c) => c.channel === 'WEBCHAT');
  const emails = chats.filter((c) => c.channel === 'EMAIL');
  const channels = [
    { label: 'Calls', total: calls.length, handed: calls.filter((c) => c.escalated).length },
    { label: 'WhatsApp', total: whatsapp.length, handed: whatsapp.filter((c) => c.handedOffAt).length },
    { label: 'Web chat', total: webchat.length, handed: webchat.filter((c) => c.handedOffAt).length },
    { label: 'Email', total: emails.length, handed: emails.filter((c) => c.handedOffAt).length },
  ].filter((c) => c.label !== 'Email' || c.total > 0);
  const all = channels.reduce((n, c) => n + c.total, 0);
  const handedAll = channels.reduce((n, c) => n + c.handed, 0);

  const perAgent = agents.map((a) => {
    const ac = calls.filter((c) => c.agentId === a.id);
    const ch = chats.filter((c) => c.agentId === a.id);
    const mins = ac.reduce((n, c) => n + (c.durationMin ?? 0), 0);
    const handed = ac.filter((c) => c.escalated).length + ch.filter((c) => c.handedOffAt).length;
    return {
      ...a, calls: ac.length, chats: ch.length, avg: ac.length ? mins / ac.length : 0,
      handedRate: ac.length + ch.length ? Math.round((handed / (ac.length + ch.length)) * 100) : 0,
      cost: ac.reduce((n, c) => n + ((c.costBreakdown as any)?.total_cost_zar ?? 0), 0),
    };
  }).sort((a, b) => b.calls + b.chats - (a.calls + a.chats));

  const series = interactionSeries(since, days, calls.map((call) => call.createdAt), chats.map((chat) => chat.createdAt));

  return (
    <div className="space-y-6">
      <div data-rise className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Analytics</h1>
          <p className="page-lead">When customers get in touch, on which channel, and how often your agents need a person.</p>
        </div>
        <nav className="flex flex-wrap gap-2" aria-label="Date range">
          {Object.keys(RANGES).map((k) => (
            <TabLink key={k} href={`/dashboard/analytics?range=${k}`} active={k === rangeKey} icon={CalendarBlank}>{k} days</TabLink>
          ))}
        </nav>
      </div>

      <section data-rise className="vh-metrics">
        <Stat label="Conversations" value={all} hint={`Calls and chats, last ${days} days`} />
        <Stat label="Handed to a person" value={all ? Math.round((handedAll / all) * 100) : 0} suffix="%" hint={`${handedAll} of ${all}`} />
        <Stat label="Average call" value={calls.length ? calls.reduce((n, c) => n + (c.durationMin ?? 0), 0) / calls.length : 0} decimals={1} suffix=" min" hint={`${calls.length} calls`} />
        <Stat label="Call spend" value={calls.reduce((n, c) => n + ((c.costBreakdown as any)?.total_cost_zar ?? 0), 0)} prefix="R" decimals={2} hint="All agents" />
      </section>

      <div data-rise className="vh-analytics-grid">
        <TrafficChart key={days} days={series} />
        <ChannelMix channels={channels} />
      </div>

      <div data-rise className="vh-analytics-grid">
        <ActivityHeatmap dates={[...calls, ...chats].map((record) => record.createdAt)} />
        <section data-rise className="panel p-5">
          <h2 className="panel-title">Handover rate by channel</h2>
          <ul className="mt-4 space-y-4">
            {channels.map((c) => (
              <li key={c.label}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium">{c.label}</span>
                  <span className="tabular-nums text-ink-muted">{c.total} · {c.total ? Math.round((c.handed / c.total) * 100) : 0}% handed over</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-canvas">
                  <div className="h-full rounded-full bg-teal-900" style={{ width: `${c.total ? (c.handed / c.total) * 100 : 0}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section data-rise className="overflow-x-auto">
        <table className="data-table min-w-[640px]">
          <thead><tr><th>Agent</th><th className="text-right">Calls</th><th className="text-right">Chats</th><th className="text-right">Average call</th><th className="text-right">Handed over</th><th className="text-right">Spend</th></tr></thead>
          <tbody>
            {perAgent.map((a) => (
              <tr key={a.id}>
                <td><Link href={`/dashboard/agents/${a.id}`} className="font-medium hover:text-teal-700">{a.name}</Link></td>
                <td className="text-right tabular-nums">{a.calls}</td>
                <td className="text-right tabular-nums">{a.chats}</td>
                <td className="text-right tabular-nums">{a.calls ? `${a.avg.toFixed(1)} min` : '—'}</td>
                <td className="text-right tabular-nums">{a.handedRate}%</td>
                <td className="text-right tabular-nums">R{a.cost.toFixed(2)}</td>
              </tr>
            ))}
            {perAgent.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-ink-muted">No agents yet.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function Stat({ label, value, hint, prefix, suffix, decimals }: { label: string; value: number; hint: string; prefix?: string; suffix?: string; decimals?: number }) {
  return (
    <div className="vh-metric">
      <span>{label}</span>
      <strong><CountUp value={value} prefix={prefix} suffix={suffix} decimals={decimals} /></strong>
      <small>{hint}</small>
    </div>
  );
}
