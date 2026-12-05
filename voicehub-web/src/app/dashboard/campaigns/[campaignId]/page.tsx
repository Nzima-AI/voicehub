import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, Info, PhoneIncoming, PhoneOutgoing } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { featureAllowed } from '@/lib/plan';
import { CAMPAIGN_STATUS, LEAD_STATUS, WEEKDAYS } from '@/lib/campaigns';
import CampaignForm, { AddLeadsForm } from '../CampaignForm';
import { markDoNotContact, setCampaignStatus } from '../actions';

export const dynamic = 'force-dynamic';

const rand = (n: number) => `R${n.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
const when = (d: Date) => d.toLocaleString('en-ZA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Johannesburg' });
/** "2026-12-10T08:00" in South African time, for a datetime-local field. */
const localInput = (d: Date | null) => (d ? new Date(d.getTime() + 2 * 3_600_000).toISOString().slice(0, 16) : '');

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="vh-metric">
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}

export default async function CampaignPage({ params, searchParams }: { params: { campaignId: string }; searchParams: { skipped?: string } }) {
  const ws = await getWorkspace();
  const campaign = await db.campaign.findFirst({
    where: { id: params.campaignId, accountId: ws.accountId },
    include: { agent: { select: { name: true } }, callerNumber: true },
  });
  if (!campaign) notFound();
  const inbound = campaign.type === 'INBOUND';
  const canManage = ws.can('AGENT_MANAGER');

  const [calls, leads, leadCount, leadsByStatus, captured, agents, numbers, outboundAllowed] = await Promise.all([
    db.call.findMany({
      where: { campaignId: campaign.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, createdAt: true, fromNumber: true, toNumber: true, durationMin: true, escalated: true, outcome: true, outcomeNote: true, costBreakdown: true },
    }),
    inbound ? Promise.resolve([]) : db.campaignLead.findMany({ where: { campaignId: campaign.id }, orderBy: [{ updatedAt: 'desc' }], take: 200 }),
    inbound ? Promise.resolve(0) : db.campaignLead.count({ where: { campaignId: campaign.id } }),
    inbound ? Promise.resolve([]) : db.campaignLead.groupBy({ by: ['status'], where: { campaignId: campaign.id }, _count: true }),
    db.lead.count({ where: { call: { campaignId: campaign.id } } }),
    canManage ? db.agent.findMany({ where: { accountId: ws.accountId, isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }) : Promise.resolve([]),
    canManage ? db.phoneNumber.findMany({ where: { accountId: ws.accountId }, orderBy: { createdAt: 'asc' } }) : Promise.resolve([]),
    featureAllowed(ws.accountId, 'campaigns'),
  ]);

  const status = (s: string) => leadsByStatus.find((g) => g.status === s)?._count ?? 0;
  const minutes = calls.reduce((n, c) => n + (c.durationMin ?? 0), 0);
  const cost = calls.reduce((n, c) => n + ((c.costBreakdown as any)?.total_cost_zar ?? 0), 0);
  const outcomes = campaign.outcomes.map((o) => ({ label: o, count: calls.filter((c) => c.outcome === o).length }));
  const labelled = outcomes.reduce((n, o) => n + o.count, 0);
  const goal = outcomes[0];
  const callers = new Set(calls.map((c) => c.fromNumber).filter(Boolean)).size;
  const reached = status('COMPLETED');
  const dialled = leadCount - status('PENDING') - status('QUEUED');
  const blocked = !inbound && campaign.status !== 'RUNNING' && !outboundAllowed;

  return (
    <div className="max-w-6xl">
      <Link href="/dashboard/campaigns" className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft size={14} />Campaigns</Link>
      <div data-rise className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm text-ink-muted">
            {inbound ? <PhoneIncoming size={16} /> : <PhoneOutgoing size={16} />}
            {inbound ? 'Inbound' : 'Outbound'} · {campaign.agent.name} · {inbound ? `answers ${campaign.callerNumber.e164}` : `calls from ${campaign.callerNumber.e164}`}
          </p>
          <h1 className="page-title mt-1">{campaign.name}</h1>
          <p className="page-lead">
            {inbound
              ? campaign.startsAt || campaign.endsAt
                ? `${campaign.startsAt ? `From ${when(campaign.startsAt)}` : 'From when it starts'}${campaign.endsAt ? ` until ${when(campaign.endsAt)}` : ', until you finish it'}. Calls to the number outside that time get its usual agent.`
                : 'Calls to the number get this campaign until you finish it.'
              : `${WEEKDAYS.filter((d) => campaign.callDays.includes(d.value)).map((d) => d.label).join(', ')}, ${campaign.callWindowStart}–${campaign.callWindowEnd} · up to ${campaign.maxConcurrentCalls} at once · ${campaign.maxAttempts} attempt${campaign.maxAttempts === 1 ? '' : 's'}, ${campaign.retryHours} h apart`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="vh-count">{CAMPAIGN_STATUS[campaign.status]}</span>
          {canManage && campaign.status !== 'RUNNING' && (
            <form action={setCampaignStatus}>
              <input type="hidden" name="campaignId" value={campaign.id} /><input type="hidden" name="status" value="RUNNING" />
              <button type="submit" className="btn-primary btn-sm" disabled={blocked || (!inbound && !leadCount)}>{campaign.status === 'DRAFT' ? 'Start' : campaign.status === 'COMPLETED' ? 'Run again' : 'Resume'}</button>
            </form>
          )}
          {canManage && campaign.status === 'RUNNING' && (
            <form action={setCampaignStatus}>
              <input type="hidden" name="campaignId" value={campaign.id} /><input type="hidden" name="status" value="PAUSED" />
              <button type="submit" className="btn-ghost btn-sm !bg-white">Pause</button>
            </form>
          )}
          {canManage && campaign.status !== 'COMPLETED' && campaign.status !== 'DRAFT' && (
            <form action={setCampaignStatus}>
              <input type="hidden" name="campaignId" value={campaign.id} /><input type="hidden" name="status" value="COMPLETED" />
              <button type="submit" className="btn-ghost btn-sm !bg-white">Finish</button>
            </form>
          )}
        </div>
      </div>

      {searchParams.skipped && (
        <p data-rise className="mb-4 flex items-center gap-2 text-sm text-ink-muted"><Info size={16} className="shrink-0" />{searchParams.skipped} rows were skipped: no valid phone number, or listed twice.</p>
      )}
      {blocked && (
        <p data-rise className="vh-plan-notice mb-4">Outbound campaigns are on the Business plan and custom plans. <a href="/dashboard/billing">See Billing</a>.</p>
      )}

      <section data-rise className="vh-metrics mb-6">
        {inbound ? (<>
          <Metric label="Calls" value={calls.length.toLocaleString('en-ZA')} hint={`${callers} different caller${callers === 1 ? '' : 's'}`} />
          <Metric label={goal ? goal.label : 'Outcomes'} value={goal ? goal.count.toLocaleString('en-ZA') : '0'} hint={`${pct(goal?.count ?? 0, calls.length)}% of calls`} />
          <Metric label="Leads captured" value={captured.toLocaleString('en-ZA')} hint={`${calls.filter((c) => c.escalated).length} handed to a person`} />
          <Metric label="Cost" value={rand(cost)} hint={`${Math.round(minutes).toLocaleString('en-ZA')} min${goal?.count ? ` · ${rand(cost / goal.count)} per ${goal.label.toLowerCase()}` : ''}`} />
        </>) : (<>
          <Metric label="Reached" value={`${pct(reached, dialled)}%`} hint={`${reached} of ${dialled} called · ${leadCount} in the list`} />
          <Metric label={goal ? goal.label : 'Outcomes'} value={goal ? goal.count.toLocaleString('en-ZA') : '0'} hint={`${pct(goal?.count ?? 0, reached)}% of people reached`} />
          <Metric label="Voicemail and no answer" value={(status('VOICEMAIL') + status('NO_ANSWER')).toLocaleString('en-ZA')} hint={`${status('VOICEMAIL')} message${status('VOICEMAIL') === 1 ? '' : 's'} left · ${status('DO_NOT_CONTACT')} asked not to be called`} />
          <Metric label="Cost" value={rand(cost)} hint={`${Math.round(minutes).toLocaleString('en-ZA')} min${goal?.count ? ` · ${rand(cost / goal.count)} per ${goal.label.toLowerCase()}` : ''}`} />
        </>)}
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <section data-rise className="panel p-5" aria-labelledby="outcomes-title">
          <h2 id="outcomes-title" className="panel-title">Outcomes</h2>
          <p className="mt-0.5 text-sm text-ink-muted">The AI picks one after each conversation.</p>
          <ul className="mt-4 grid gap-3">
            {outcomes.map((o) => (
              <li key={o.label}>
                <div className="flex justify-between text-sm"><span>{o.label}</span><span className="tabular-nums text-ink-muted">{o.count}</span></div>
                <div className="vh-bar"><span style={{ width: `${pct(o.count, labelled || 1)}%` }} /></div>
              </li>
            ))}
          </ul>
          {!labelled && <p className="mt-4 text-sm text-ink-muted">Outcomes appear here after the first answered calls.</p>}
        </section>

        {inbound ? (
          <section data-rise className="panel overflow-hidden" aria-labelledby="calls-title">
            <h2 id="calls-title" className="panel-title p-5 pb-3">Calls</h2>
            {calls.length ? (
              <div className="relative overflow-x-auto">
                <table className="data-table">
                  <thead><tr><th>When</th><th>Caller</th><th>Outcome</th><th className="text-right">Min</th><th><span className="sr-only">Open</span></th></tr></thead>
                  <tbody>
                    {calls.slice(0, 100).map((c) => (
                      <tr key={c.id}>
                        <td className="whitespace-nowrap">{when(c.createdAt)}</td>
                        <td className="whitespace-nowrap">{c.fromNumber ?? 'Unknown'}</td>
                        <td><span className="font-medium">{c.outcome ?? '—'}</span>{c.outcomeNote && <span className="block text-xs text-ink-muted">{c.outcomeNote}</span>}</td>
                        <td className="text-right tabular-nums">{(c.durationMin ?? 0).toFixed(1)}</td>
                        <td className="text-right"><Link href={`/dashboard/calls/${c.id}`} className="inline-flex items-center gap-1 text-sm underline underline-offset-4">Open<ArrowUpRight size={13} /></Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="px-5 pb-5 text-sm text-ink-muted">{campaign.status === 'RUNNING' ? `Waiting for the first call to ${campaign.callerNumber.e164}.` : 'Start the campaign, then share the number in your ad, flyer or sale.'}</p>}
          </section>
        ) : (
          <section data-rise className="panel overflow-hidden" aria-labelledby="leads-title">
            <div className="flex flex-wrap items-baseline justify-between gap-2 p-5 pb-3">
              <h2 id="leads-title" className="panel-title">Leads</h2>
              <span className="text-xs text-ink-muted">{leadCount > leads.length ? `Latest ${leads.length} of ${leadCount}` : `${leadCount} in the list`}</span>
            </div>
            {leads.length ? (
              <div className="relative overflow-x-auto">
                <table className="data-table">
                  <thead><tr><th>Lead</th><th>Status</th><th>Outcome</th><th className="text-right">Tries</th><th><span className="sr-only">Do not call</span></th></tr></thead>
                  <tbody>
                    {leads.map((l) => (
                      <tr key={l.id}>
                        <td><span className="font-medium">{l.name ?? l.phone}</span><span className="block text-xs text-ink-muted">{[l.name ? l.phone : null, l.company].filter(Boolean).join(' · ')}</span></td>
                        <td className="whitespace-nowrap">{LEAD_STATUS[l.status]}</td>
                        <td><span className="font-medium">{l.outcome ?? '—'}</span>{l.outcomeNote && <span className="block text-xs text-ink-muted">{l.outcomeNote}</span>}</td>
                        <td className="text-right tabular-nums">{l.attempts}</td>
                        <td className="text-right">
                          {canManage && l.status !== 'DO_NOT_CONTACT' && (
                            <form action={markDoNotContact}><input type="hidden" name="leadId" value={l.id} /><button type="submit" className="whitespace-nowrap text-xs text-ink-muted underline underline-offset-4 hover:text-ink">Don’t call</button></form>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="px-5 pb-5 text-sm text-ink-muted">No leads yet. Add some below.</p>}
          </section>
        )}
      </div>

      {canManage && !inbound && (
        <section data-rise className="panel mt-6 p-5 md:p-6" aria-labelledby="add-title">
          <h2 id="add-title" className="panel-title">Add leads</h2>
          <p className="mb-4 mt-0.5 text-sm text-ink-muted">People already in the list, and numbers on your do-not-call list, are skipped.</p>
          <AddLeadsForm campaignId={campaign.id} />
        </section>
      )}

      {canManage && (
        <details data-rise className="panel vh-disclosure mt-6 p-5 md:p-6">
          <summary className="panel-title cursor-pointer">Script and settings</summary>
          <div className="mt-5">
            <CampaignForm
              agents={agents}
              numbers={numbers.map((n) => ({ id: n.id, label: n.label ? `${n.label} · ${n.e164}` : n.e164 }))}
              outboundAllowed={outboundAllowed}
              defaults={{
                id: campaign.id, type: campaign.type, name: campaign.name, agentId: campaign.agentId, numberId: campaign.callerNumberId,
                script: campaign.script ?? '', firstMessage: campaign.firstMessage ?? '', voicemailMessage: campaign.voicemailMessage ?? '',
                outcomes: campaign.outcomes, concurrent: campaign.maxConcurrentCalls, attempts: campaign.maxAttempts, retryHours: campaign.retryHours,
                days: campaign.callDays, windowStart: campaign.callWindowStart, windowEnd: campaign.callWindowEnd,
                startsAt: localInput(campaign.startsAt), endsAt: localInput(campaign.endsAt),
              }}
            />
          </div>
        </details>
      )}
    </div>
  );
}
