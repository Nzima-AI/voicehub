import Link from 'next/link';
import { ArrowsLeftRight, PhoneIncoming } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import InteractionDesk from '@/components/insights/InteractionDesk';
import type { Interaction } from '@/components/insights/InteractionDesk';

const FILTERS = {
  all: { label: 'All calls', where: {} },
  transferred: { label: 'Transferred to a person', where: { escalated: true } },
  ai: { label: 'Finished by the agent', where: { escalated: false } },
};

export default async function CallsPage({ searchParams }: { searchParams: { filter?: string; agent?: string; view?: string } }) {
  const { accountId } = await getWorkspace();
  const filterKey = Object.prototype.hasOwnProperty.call(FILTERS, searchParams.filter ?? 'all') ? (searchParams.filter ?? 'all') : 'all';
  const filter = FILTERS[filterKey as keyof typeof FILTERS];

  const [calls, agents] = await Promise.all([
    db.call.findMany({
      where: { accountId, ...filter.where, ...(searchParams.agent ? { agentId: searchParams.agent } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { agent: { select: { name: true } }, transcript: { select: { turns: true } }, lead: { select: { id: true } } },
    }),
    db.agent.findMany({ where: { accountId }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);

  const qs = (k: string, v?: string) => {
    const p = new URLSearchParams();
    const merged = { filter: filterKey, agent: searchParams.agent, view: searchParams.view, [k]: v };
    for (const [key, val] of Object.entries(merged)) if (val && !(key === 'filter' && val === 'all')) p.set(key, val);
    const s = p.toString();
    return `/dashboard/calls${s ? `?${s}` : ''}`;
  };

  return (
    <div>
      <header data-rise className="vh-page-heading mb-5">
        <div><h1>Calls</h1><p>Review conversations, durations, outcomes and costs.</p></div>
        <nav className="flex gap-2" aria-label="View options">
          <Link href={qs('view')} className={searchParams.view !== 'table' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}>Call desk</Link>
          <Link href={qs('view', 'table')} className={searchParams.view === 'table' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}>Table</Link>
        </nav>
      </header>

      <div data-rise className="mb-4 flex flex-wrap items-center gap-2">
        {Object.entries(FILTERS).map(([key, f]) => (
          <Link key={key} href={qs('filter', key)} className={`chip border px-3 py-1.5 text-[13px] ${key === filterKey ? 'border-teal-900 bg-teal-900 text-white' : 'border-line bg-white text-ink-soft hover:border-ink/20'}`}>
            {f.label}
          </Link>
        ))}
        {agents.length > 1 && (
          <div className="ml-auto flex flex-wrap gap-2">
            <Link href={qs('agent', undefined)} className={`chip border px-3 py-1.5 text-[13px] ${!searchParams.agent ? 'border-ink/30 bg-white' : 'border-line bg-white text-ink-muted'}`}>Every agent</Link>
            {agents.map((a) => (
              <Link key={a.id} href={qs('agent', a.id)} className={`chip border px-3 py-1.5 text-[13px] ${searchParams.agent === a.id ? 'border-ink/30 bg-white' : 'border-line bg-white text-ink-muted'}`}>{a.name}</Link>
            ))}
          </div>
        )}
      </div>

      <div data-rise data-tour="calls" className="overflow-x-auto">
        {searchParams.view !== 'table' ? <InteractionDesk key={`${filterKey}-${searchParams.agent ?? ''}`} kind="Calls" records={calls.map((call) => {
          const turns = (call.transcript?.turns as { role: string; text: string }[] | undefined) ?? [];
          const cost = (call.costBreakdown as { total_cost_zar?: number } | null)?.total_cost_zar;
          return {
            id: call.id, customer: call.fromNumber ?? 'Unknown caller', channel: 'Voice', agent: call.agent.name,
            date: call.createdAt.toLocaleString('en-ZA', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Johannesburg' }),
            status: call.escalated ? 'Transferred' : call.lead ? 'Lead saved' : 'Finished by agent',
            turns: turns.map((turn): Interaction['turns'][number] => ({
              text: turn.text, speaker: turn.role === 'user' ? 'Customer' : turn.role === 'staff' ? 'Team' : 'Agent',
            })),
            facts: [
              { label: 'Duration', value: call.durationMin != null ? `${call.durationMin.toFixed(1)} min` : '—' },
              { label: 'Cost', value: cost != null ? `R${cost.toFixed(2)}` : '—' },
              { label: 'Agent', value: call.agent.name },
            ],
            href: `/dashboard/calls/${call.id}`,
          };
        })} /> : (
        <table className="data-table min-w-[760px]">
          <thead>
            <tr><th>Caller</th><th>What they asked</th><th>Agent</th><th>Length</th><th>Outcome</th><th className="text-right">Cost</th></tr>
          </thead>
          <tbody>
            {calls.map((c) => {
              const turns = (c.transcript?.turns as any[]) ?? [];
              const ask = turns.find((t) => t.role === 'user')?.text;
              return (
                <tr key={c.id}>
                  <td>
                    <Link href={`/dashboard/calls/${c.id}`} className="flex items-center gap-2.5 font-medium text-ink hover:text-teal-700">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-50 text-teal-900"><PhoneIncoming size={14} /></span>
                      <span className="font-mono text-[13px]">{c.fromNumber ?? 'Unknown'}</span>
                    </Link>
                    <div className="mt-0.5 pl-[38px] text-xs text-ink-muted">{c.createdAt.toLocaleString('en-ZA', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Johannesburg' })}</div>
                  </td>
                  <td className="max-w-xs truncate text-ink-soft">{ask ?? '—'}</td>
                  <td className="text-ink-soft">{c.agent.name}</td>
                  <td className="tabular-nums">{c.durationMin != null ? `${c.durationMin.toFixed(1)} min` : '—'}</td>
                  <td>
                    {c.escalated ? (
                      <span className="chip bg-orange-50 text-orange-600"><ArrowsLeftRight size={12} />Transferred</span>
                    ) : c.lead ? (
                      <span className="chip bg-teal-50 text-teal-900">Lead saved</span>
                    ) : (
                      <span className="chip bg-canvas text-ink-muted">Finished by agent</span>
                    )}
                  </td>
                  <td className="text-right tabular-nums">{(c.costBreakdown as any)?.total_cost_zar != null ? `R${(c.costBreakdown as any).total_cost_zar.toFixed(2)}` : '—'}</td>
                </tr>
              );
            })}
            {calls.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-ink-muted">No calls here yet. Calls appear once an agent has a number under Numbers.</td></tr>}
          </tbody>
        </table>
        )}
      </div>
    </div>
  );
}
