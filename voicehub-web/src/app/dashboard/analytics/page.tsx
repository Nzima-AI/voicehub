import Link from 'next/link';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { Bars, CountUp } from '@/components/motion';

const DAY = 86_400_000;
const SA = 'Africa/Johannesburg';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HOURS = Array.from({ length: 15 }, (_, i) => i + 6); // 06:00 to 20:00
const RANGES = { '7': 7, '30': 30, '90': 90 } as const;

/** When customers get in touch, how each channel and agent does, over a chosen range. */
export default async function AnalyticsPage({ searchParams }: { searchParams: { range?: string } }) {
  const { accountId } = await getWorkspace();
  const rangeKey = (searchParams.range ?? '30') in RANGES ? (searchParams.range ?? '30') : '30';
  const days = RANGES[rangeKey as keyof typeof RANGES];
  const since = new Date(Date.now() - (days - 1) * DAY);
  since.setHours(0, 0, 0, 0);

  const [calls, chats, agents] = await Promise.all([
    db.call.findMany({ where: { accountId, createdAt: { gte: since } }, select: { createdAt: true, agentId: true, durationMin: true, escalated: true, costBreakdown: true } }),
    db.conversation.findMany({ where: { accountId, createdAt: { gte: since } }, select: { createdAt: true, agentId: true, channel: true, handedOffAt: true } }),
    db.agent.findMany({ where: { accountId }, select: { id: true, name: true } }),
  ]);

  // Day of week x hour, in South African time.
  const grid = DAYS.map(() => HOURS.map(() => 0));
  const place = (d: Date) => {
    const parts = new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: '2-digit', hour12: false, timeZone: SA }).formatToParts(d);
    const wd = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
    const hr = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    const r = DAYS.indexOf(wd), c = HOURS.indexOf(hr);
    if (r >= 0 && c >= 0) grid[r][c]++;
  };
  calls.forEach((c) => place(c.createdAt));
  chats.forEach((c) => place(c.createdAt));
  const peak = Math.max(1, ...grid.flat());
  let busiest = { r: 0, c: 0, n: 0 };
  grid.forEach((row, r) => row.forEach((n, c) => { if (n > busiest.n) busiest = { r, c, n }; }));

  const whatsapp = chats.filter((c) => c.channel === 'WHATSAPP');
  const webchat = chats.filter((c) => c.channel === 'WEBCHAT');
  const channels = [
    { label: 'Calls', total: calls.length, handed: calls.filter((c) => c.escalated).length },
    { label: 'WhatsApp', total: whatsapp.length, handed: whatsapp.filter((c) => c.handedOffAt).length },
    { label: 'Web chat', total: webchat.length, handed: webchat.filter((c) => c.handedOffAt).length },
  ];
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

  const dayKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: SA });
  const perDay = new Map<string, number>();
  for (const c of [...calls, ...chats]) perDay.set(dayKey(c.createdAt), (perDay.get(dayKey(c.createdAt)) ?? 0) + 1);
  const series = Array.from({ length: days }, (_, i) => perDay.get(dayKey(new Date(since.getTime() + i * DAY))) ?? 0);
  const labels = Array.from({ length: days }, (_, i) => new Date(since.getTime() + i * DAY).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', timeZone: SA }));

  return (
    <div className="space-y-6">
      <div data-rise className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Analytics</h1>
          <p className="page-lead">When customers get in touch, on which channel, and how often your agents need a person.</p>
        </div>
        <div className="flex rounded-full border border-line bg-white p-1 text-[13px]">
          {Object.keys(RANGES).map((k) => (
            <Link key={k} href={`/dashboard/analytics?range=${k}`} className={`rounded-full px-3 py-1.5 ${k === rangeKey ? 'bg-teal-900 text-white' : 'text-ink-soft hover:text-ink'}`}>{k} days</Link>
          ))}
        </div>
      </div>

      <section data-rise className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Conversations" value={all} hint={`Calls and chats, last ${days} days`} />
        <Stat label="Handed to a person" value={all ? Math.round((handedAll / all) * 100) : 0} suffix="%" hint={`${handedAll} of ${all}`} />
        <Stat label="Average call" value={calls.length ? calls.reduce((n, c) => n + (c.durationMin ?? 0), 0) / calls.length : 0} decimals={1} suffix=" min" hint={`${calls.length} calls`} />
        <Stat label="Call spend" value={calls.reduce((n, c) => n + ((c.costBreakdown as any)?.total_cost_zar ?? 0), 0)} prefix="R" decimals={2} hint="All agents" />
      </section>

      <section data-rise className="panel p-5">
        <div className="mb-3 flex items-baseline justify-between text-sm">
          <h2 className="panel-title">Calls and chats per day</h2>
          <span className="text-xs text-ink-muted">Hover a bar for its day</span>
        </div>
        <Bars data={series} labels={labels} height={120} />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section data-rise data-tour="heatmap" className="panel p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="panel-title">Busiest days and hours</h2>
            {busiest.n > 0 && <span className="text-xs text-ink-muted">Busiest: {DAYS[busiest.r]} {String(HOURS[busiest.c]).padStart(2, '0')}:00</span>}
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] table-fixed border-separate border-spacing-[3px] text-[11px]">
              <thead><tr><th className="w-10" />{HOURS.map((h) => <th key={h} className="font-normal text-ink-muted">{h % 3 === 0 ? String(h).padStart(2, '0') : ''}</th>)}</tr></thead>
              <tbody>
                {grid.map((row, r) => (
                  <tr key={r}>
                    <th className="pr-2 text-left font-normal text-ink-muted">{DAYS[r]}</th>
                    {row.map((n, c) => (
                      <td key={c} title={`${DAYS[r]} ${String(HOURS[c]).padStart(2, '0')}:00 · ${n}`} className="h-7 rounded-[5px]"
                        style={{ background: n ? `rgba(11,59,60,${0.1 + 0.85 * (n / peak)})` : 'rgba(12,29,30,0.04)' }} />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-ink-muted">South African time. Darker squares had more calls and chats.</p>
        </section>

        <section data-rise className="panel p-5">
          <h2 className="panel-title">By channel</h2>
          <ul className="mt-4 space-y-4">
            {channels.map((c) => (
              <li key={c.label}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium">{c.label}</span>
                  <span className="tabular-nums text-ink-muted">{c.total} · {c.total ? Math.round((c.handed / c.total) * 100) : 0}% handed over</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-canvas">
                  <div className="h-full rounded-full bg-teal-900" style={{ width: `${all ? (c.total / all) * 100 : 0}%` }} />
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
    <div className="panel p-5">
      <div className="text-[13px] text-ink-muted">{label}</div>
      <div className="mt-1.5 text-[30px] leading-none tracking-[-0.03em]"><CountUp value={value} prefix={prefix} suffix={suffix} decimals={decimals} /></div>
      <div className="mt-2 text-xs text-ink-muted">{hint}</div>
    </div>
  );
}
