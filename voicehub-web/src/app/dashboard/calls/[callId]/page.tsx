import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowsLeftRight, Robot, User } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';

/** One call: the transcript beside what came of it (ticket, lead, transfer, cost). */
export default async function CallPage({ params }: { params: { callId: string } }) {
  const { accountId } = await getWorkspace();
  const call = await db.call.findFirst({
    where: { id: params.callId, accountId }, // scoped — can't open another tenant's call
    include: { agent: { select: { id: true, name: true } }, transcript: true, lead: true },
  });
  if (!call) notFound();

  const tickets = await db.supportTicket.findMany({ where: { accountId, callSid: call.callSid }, orderBy: { createdAt: 'asc' } });
  const turns = ((call.transcript?.turns as any[]) ?? []) as { role: string; text: string; t: number }[];
  const cost = call.costBreakdown as any;
  const start = turns[0]?.t ?? call.createdAt.getTime();

  return (
    <div className="max-w-5xl">
      <Link href="/dashboard/calls" className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft size={14} />Calls</Link>
      <div data-rise className="mb-6 mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title font-mono text-[26px]">{call.fromNumber ?? 'Unknown caller'}</h1>
          <p className="page-lead">
            {call.createdAt.toLocaleString('en-ZA', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Africa/Johannesburg' })} · answered by{' '}
            <Link href={`/dashboard/agents/${call.agent.id}`} className="link">{call.agent.name}</Link>
          </p>
        </div>
        {call.escalated && <span className="chip bg-orange-50 px-3 py-1 text-orange-600"><ArrowsLeftRight size={13} />Transferred to a person</span>}
      </div>

      {(call.summary || call.recordingSid) && (
        <section data-rise className="panel vh-call-recap mb-6 grid gap-4 p-5">
          {call.summary && (
            <div>
              <h2 className="panel-title">Summary</h2>
              <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{call.summary}</p>
            </div>
          )}
          {call.recordingSid && (
            <div>
              <h2 className="panel-title">Recording{call.recordingSeconds ? <span className="ml-2 text-xs font-normal text-ink-muted">{fmt(call.recordingSeconds * 1000)}</span> : null}</h2>
              <audio className="mt-2 w-full" controls preload="none" src={`/api/calls/${call.id}/recording`}>
                Your browser can’t play this recording.
              </audio>
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section data-rise className="panel">
          <div className="panel-head"><h2 className="panel-title">Transcript</h2><span className="text-xs text-ink-muted">{turns.length} turns</span></div>
          <ol className="space-y-4 p-5">
            {turns.map((t, i) => (
              <li key={i} className="flex gap-3">
                <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${t.role === 'user' ? 'bg-canvas text-ink-soft' : 'bg-teal-900 text-white'}`}>
                  {t.role === 'user' ? <User size={14} /> : <Robot size={14} />}
                </span>
                <div className="min-w-0">
                  <div className="text-xs text-ink-muted">{t.role === 'user' ? 'Caller' : call.agent.name} · <span className="font-mono">{fmt(t.t - start)}</span></div>
                  <p className="mt-0.5 text-[15px] leading-relaxed">{t.text}</p>
                </div>
              </li>
            ))}
            {turns.length === 0 && <li className="text-sm text-ink-muted">No transcript was saved for this call.</li>}
          </ol>
        </section>

        <aside className="space-y-6">
          {call.fromNumber && (
            <Link href={`/dashboard/customers/${encodeURIComponent(call.fromNumber)}`} className="btn-ghost w-full justify-center">Customer history</Link>
          )}
          <section data-rise className="panel p-5">
            <h2 className="panel-title">Call</h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <Row k="Length" v={call.durationMin != null ? `${call.durationMin.toFixed(1)} minutes` : '—'} />
              <Row k="Number called" v={call.toNumber ?? '—'} mono />
              <Row k="Total cost" v={cost?.total_cost_zar != null ? `R${cost.total_cost_zar.toFixed(2)}` : '—'} />
              {cost?.provider_cost_zar != null && <Row k="Providers" v={`R${cost.provider_cost_zar.toFixed(2)}`} />}
              {cost?.platform_fee_zar != null && <Row k="Platform" v={`R${cost.platform_fee_zar.toFixed(2)}`} />}
            </dl>
          </section>
          <section data-rise className="panel p-5">
            <h2 className="panel-title">What came of it</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {tickets.map((t) => (
                <li key={t.id} className="rounded-xl border border-line px-3 py-2.5">
                  <div className="font-medium">{t.subject}</div>
                  <div className="text-xs text-ink-muted">Ticket · {t.priority.toLowerCase()} · {t.status.replace('_', ' ').toLowerCase()}</div>
                </li>
              ))}
              {call.lead && (
                <li className="rounded-xl border border-line px-3 py-2.5">
                  <div className="font-medium">{call.lead.name ?? call.lead.phone ?? 'Lead'}</div>
                  <div className="text-xs text-ink-muted">Lead · {call.lead.stage}</div>
                </li>
              )}
              {!tickets.length && !call.lead && <li className="text-ink-muted">{call.escalated ? 'Transferred to your team over SIP.' : 'The agent finished this call on its own.'}</li>}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-muted">{k}</dt>
      <dd className={`text-right tabular-nums ${mono ? 'font-mono text-[13px]' : ''}`}>{v}</dd>
    </div>
  );
}

function fmt(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
