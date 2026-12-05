import Link from 'next/link';
import { ArrowUpRight, MagnifyingGlass } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/staff';
import { customBill, monthOf } from '@/lib/customPlan';
import { getTierConfig } from '@/lib/pricing';
import TermsForm, { type Terms } from './TermsForm';
import { closeRequest, endCustomPlan, markInvoicePaid } from './actions';

export const dynamic = 'force-dynamic';

const rand = (n: number) => `R${n.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (d: Date) => d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * VoiceHub staff only: custom plan requests, negotiated terms for each
 * workspace, and the EFT invoices waiting to be paid.
 */
export default async function StaffBillingPage({ searchParams }: { searchParams: { account?: string; q?: string } }) {
  await requireStaff();
  const month = monthOf(new Date());
  const q = searchParams.q?.trim().slice(0, 80);

  const [requests, plans, unpaid, found, selected] = await Promise.all([
    db.planRequest.findMany({ where: { handledAt: null }, orderBy: { createdAt: 'desc' }, take: 50, include: { account: { select: { name: true } } } }),
    db.customPlan.findMany({ orderBy: { createdAt: 'desc' }, include: { account: { select: { name: true } } } }),
    db.invoice.findMany({ where: { plan: 'CUSTOM', paidAt: null }, orderBy: { dueAt: 'asc' }, take: 100, include: { account: { select: { name: true } } } }),
    q ? db.account.findMany({ where: { name: { contains: q, mode: 'insensitive' } }, take: 12, orderBy: { name: 'asc' }, include: { subscription: true } }) : Promise.resolve([]),
    searchParams.account
      ? db.account.findUnique({ where: { id: searchParams.account }, include: { customPlan: true, subscription: true, planRequests: { where: { handledAt: null }, take: 1, orderBy: { createdAt: 'desc' } } } })
      : Promise.resolve(null),
  ]);
  const usage = await db.billingUsage.findMany({ where: { accountId: { in: plans.map((p) => p.accountId) }, periodStart: month.start, periodEnd: month.end } });
  const minutesOf = (accountId: string) => usage.find((u) => u.accountId === accountId)?.minutesUsed ?? 0;

  const terms: Terms | null = selected ? (selected.customPlan ? {
    ...selected.customPlan, startsAt: isoDay(selected.customPlan.startsAt),
  } : {
    name: 'Custom', ratePerMinute: null, monthlyFeeZar: 0, minimumZar: 0, includedMinutes: 0, agents: null, numbers: null,
    whatsapp: true, campaigns: true, paymentDays: 30, startsAt: isoDay(month.start),
    notes: selected.planRequests[0] ? [
      selected.planRequests[0].monthlyMinutes && `Asked for about ${selected.planRequests[0].monthlyMinutes.toLocaleString('en-ZA')} minutes a month`,
      selected.planRequests[0].seats && `${selected.planRequests[0].seats} seats`,
      selected.planRequests[0].message,
    ].filter(Boolean).join('. ') : null,
  }) : null;

  return (
    <div className="max-w-6xl">
      <div data-rise className="mb-6">
        <h1 className="page-title">Custom plans</h1>
        <p className="page-lead">VoiceHub staff only. Agree a rate with a customer, set it here, and they’re invoiced monthly for the minutes they use.</p>
      </div>

      {selected && terms && (
        <section data-rise className="panel mb-6 p-5 md:p-6" aria-labelledby="terms-title">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="terms-title" className="panel-title">Terms for {selected.name}</h2>
              <p className="mt-0.5 text-sm text-ink-muted">
                Now on {selected.customPlan ? selected.customPlan.name : getTierConfig(selected.subscription?.plan ?? 'STARTER').label}
                {selected.subscription?.payfastToken && !selected.customPlan ? '. Saving stops their PayFast card subscription.' : '.'}
              </p>
            </div>
            <Link href="/dashboard/staff" className="btn-ghost btn-sm">Close</Link>
          </div>
          <TermsForm key={selected.id} accountId={selected.id} terms={terms} existing={!!selected.customPlan} />
          {selected.customPlan && (
            <form action={endCustomPlan} className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
              <input type="hidden" name="accountId" value={selected.id} />
              <p className="text-sm text-ink-muted">Ending the plan invoices this month so far and gives them 7 days to choose a plan under Billing.</p>
              <button type="submit" className="btn-ghost btn-sm">End custom plan</button>
            </form>
          )}
        </section>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <section data-rise className="panel p-5" aria-labelledby="requests-title">
          <h2 id="requests-title" className="panel-title">Requests</h2>
          {requests.length ? (
            <ul className="mt-3 divide-y divide-[var(--vh-border)]">
              {requests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">{r.account.name}</p>
                    <p className="text-sm text-ink-muted">
                      {[r.monthlyMinutes && `${r.monthlyMinutes.toLocaleString('en-ZA')} min a month`, r.seats && `${r.seats} seats`, r.requestedBy, day(r.createdAt)].filter(Boolean).join(' · ')}
                    </p>
                    {r.message && <p className="mt-1 text-sm text-ink-soft">{r.message}</p>}
                  </div>
                  <div className="flex gap-2">
                    <Link href={`/dashboard/staff?account=${r.accountId}`} className="btn-primary btn-sm">Set terms</Link>
                    <form action={closeRequest}><input type="hidden" name="requestId" value={r.id} /><button type="submit" className="btn-ghost btn-sm">Close</button></form>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-ink-muted">No open requests. Workspaces ask from their Billing page.</p>}
        </section>

        <section data-rise className="panel p-5" aria-labelledby="find-title">
          <h2 id="find-title" className="panel-title">Find a workspace</h2>
          <form className="mt-3 flex gap-2" role="search">
            <input name="q" defaultValue={q} placeholder="Business name" aria-label="Business name" className="min-w-0 flex-1 border px-3 py-2" />
            <button type="submit" className="btn-ghost btn-sm"><MagnifyingGlass size={15} />Search</button>
          </form>
          {q && (found.length ? (
            <ul className="mt-3 divide-y divide-[var(--vh-border)]">
              {found.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0"><p className="truncate font-medium">{a.name}</p><p className="text-xs text-ink-muted">{getTierConfig(a.subscription?.plan ?? 'STARTER').label} · {a.subscription?.status.toLowerCase().replace('_', ' ') ?? 'trialing'}</p></div>
                  <Link href={`/dashboard/staff?account=${a.id}&q=${encodeURIComponent(q)}`} className="inline-flex items-center gap-1 text-sm underline underline-offset-4">Set terms<ArrowUpRight size={13} /></Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-ink-muted">No workspace matches “{q}”.</p>)}
        </section>
      </div>

      <section data-rise className="panel mt-6 overflow-hidden" aria-labelledby="plans-title">
        <h2 id="plans-title" className="panel-title p-5 pb-3">On custom plans</h2>
        {plans.length ? (
          <div className="relative overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Workspace</th><th>Terms</th><th className="text-right">Minutes this month</th><th className="text-right">So far</th><th><span className="sr-only">Edit</span></th></tr></thead>
              <tbody>
                {plans.map((p) => {
                  const bill = customBill(p, minutesOf(p.accountId));
                  return (
                    <tr key={p.id}>
                      <td className="font-medium">{p.account.name}</td>
                      <td>{rand(p.ratePerMinute)}/min{p.monthlyFeeZar ? ` + ${rand(p.monthlyFeeZar)}/month` : ''}{p.minimumZar ? `, min ${rand(p.minimumZar)}` : ''} · {p.paymentDays} days</td>
                      <td className="text-right tabular-nums">{bill.minutes.toLocaleString('en-ZA')}</td>
                      <td className="text-right tabular-nums">{rand(bill.total)}</td>
                      <td className="text-right"><Link href={`/dashboard/staff?account=${p.accountId}`} className="text-sm underline underline-offset-4">Edit</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="px-5 pb-5 text-sm text-ink-muted">No workspace is on a custom plan yet.</p>}
      </section>

      <section data-rise className="panel mt-6 overflow-hidden" aria-labelledby="unpaid-title">
        <h2 id="unpaid-title" className="panel-title p-5 pb-3">Waiting for payment</h2>
        {unpaid.length ? (
          <div className="relative overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Invoice</th><th>Workspace</th><th>Due</th><th className="text-right">Amount</th><th><span className="sr-only">Mark paid</span></th></tr></thead>
              <tbody>
                {unpaid.map((inv) => (
                  <tr key={inv.id}>
                    <td className="font-medium">{inv.number}</td>
                    <td>{inv.account.name}</td>
                    <td>{inv.dueAt ? (inv.dueAt < new Date() ? <span className="text-orange-700">Overdue since {day(inv.dueAt)}</span> : day(inv.dueAt)) : '—'}</td>
                    <td className="text-right tabular-nums">{rand(inv.amountZar)}</td>
                    <td className="text-right"><form action={markInvoicePaid}><input type="hidden" name="invoiceId" value={inv.id} /><button type="submit" className="btn-ghost btn-sm">Mark paid</button></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="px-5 pb-5 text-sm text-ink-muted">Nothing outstanding. Invoices are issued on the 1st for the month before.</p>}
      </section>
    </div>
  );
}
