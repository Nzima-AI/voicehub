import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ArrowUpRight, Check, CheckCircle, Info, WarningCircle } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { PRICING_TIERS, PER_MINUTE_OVERAGE_RATE_ZAR } from '@/lib/pricing';
import { PAYFAST_IS_LIVE, payfastReady, cancelPayfastSubscription } from '@/lib/payfast';
import { getUsage } from '@/lib/plan';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

const STATUS_LABEL = { TRIALING: 'Free trial', ACTIVE: 'Active', PAST_DUE: 'Payment due', CANCELLED: 'Cancelled' } as const;

/** What the checkout route sends people back with, in words. */
const NOTICES: Record<string, { tone: 'ok' | 'warn' | 'info'; text: string }> = {
  success: { tone: 'ok', text: 'Payment received. Your plan updates as soon as PayFast confirms it, usually within a minute.' },
  cancelled: { tone: 'info', text: 'Checkout was cancelled. Nothing was charged.' },
  not_configured: { tone: 'warn', text: 'Payments aren’t switched on yet. Your trial carries on; you can choose a plan once PayFast is connected.' },
  not_allowed: { tone: 'warn', text: 'Only an owner or admin of this workspace can change its plan.' },
  no_access: { tone: 'warn', text: 'You don’t have access to that workspace.' },
  contact_sales: { tone: 'info', text: 'That plan is set up with our team. Email us and we’ll get you started.' },
  plan_cancelled: { tone: 'info', text: 'Your plan is cancelled. Nothing more is charged, and everything keeps working until the paid month ends.' },
  cancel_failed: { tone: 'warn', text: 'PayFast didn’t confirm the cancellation, so nothing changed. Try again in a minute, or email us and we’ll do it for you.' },
};

const money = (n: number) => `R${n.toLocaleString('en-ZA')}`;
const day = (d: Date) => d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });

/** Stops the PayFast subscription; the plan keeps working to the end of the month already paid. */
async function cancelPlan() {
  'use server';
  const ws = await getWorkspace();
  if (!ws.can('ADMIN')) redirect('/dashboard/billing?status=not_allowed');
  const sub = await db.subscription.findUnique({ where: { accountId: ws.accountId } });
  if (!sub || sub.status === 'CANCELLED') redirect('/dashboard/billing');
  if (sub.payfastToken) {
    const result = await cancelPayfastSubscription(sub.payfastToken);
    if (!result.ok) redirect('/dashboard/billing?status=cancel_failed');
  }
  await db.subscription.update({ where: { accountId: ws.accountId }, data: { status: 'CANCELLED', cancelAtPeriodEnd: true } });
  await logActivity(ws.accountId, ws.email, 'plan_cancelled', { plan: sub.plan });
  revalidatePath('/dashboard/billing');
  redirect('/dashboard/billing?status=plan_cancelled');
}

export default async function BillingPage({ searchParams }: { searchParams: { status?: string } }) {
  const ws = await getWorkspace();
  const [subscription, usage, invoices] = await Promise.all([
    db.subscription.findUnique({ where: { accountId: ws.accountId } }),
    getUsage(ws.accountId),
    db.invoice.findMany({ where: { accountId: ws.accountId }, orderBy: { createdAt: 'desc' }, take: 24 }),
  ]);
  const plan = subscription?.plan ?? 'STARTER';
  const status = subscription?.status ?? 'TRIALING';
  const current = PRICING_TIERS.find((t) => t.tier === plan);
  const selfServe = PRICING_TIERS.filter((t) => t.priceZarPerMonth !== null);
  const ready = payfastReady().ok;
  const canPay = ws.can('ADMIN');
  const notice = searchParams.status ? NOTICES[searchParams.status] : undefined;
  const renews = subscription?.currentPeriodEnd
    ? subscription.currentPeriodEnd.toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })
    : null;

  return (
    <div className="max-w-5xl">
      <div data-rise className="mb-6">
        <h1 className="page-title">Billing</h1>
        <p className="page-lead">Monthly plans in Rand, paid through PayFast. Change or cancel any time.</p>
      </div>

      {notice && (
        <div
          data-rise
          role="status"
          className={`mb-5 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            notice.tone === 'ok' ? 'border-orange-500/30 bg-orange-500/[0.06] text-ink' : 'border-line bg-white text-ink-soft'
          }`}
        >
          {notice.tone === 'ok' ? (
            <CheckCircle size={18} weight="fill" className="mt-px shrink-0 text-orange-500" />
          ) : notice.tone === 'warn' ? (
            <WarningCircle size={18} className="mt-px shrink-0 text-ink-muted" />
          ) : (
            <Info size={18} className="mt-px shrink-0 text-ink-muted" />
          )}
          {notice.text}
        </div>
      )}

      <section data-rise className="panel mb-6 grid gap-6 p-5 sm:grid-cols-3">
        <div>
          <div className="text-xs text-ink-muted">Current plan</div>
          <div className="mt-1 text-lg font-medium">{current?.label ?? plan}</div>
        </div>
        <div>
          <div className="text-xs text-ink-muted">Status</div>
          <div className="mt-1 flex items-center gap-2 text-lg font-medium">
            <span className={`h-2 w-2 rounded-full ${status === 'ACTIVE' ? 'bg-orange-500' : 'bg-ink-muted/40'}`} />
            {STATUS_LABEL[status]}
          </div>
        </div>
        <div>
          <div className="text-xs text-ink-muted">{status === 'CANCELLED' ? 'Plan ends' : 'Next payment'}</div>
          <div className="mt-1 text-lg font-medium">{renews ?? '—'}</div>
        </div>
      </section>

      <section data-rise className="panel vh-meter mb-6 p-5" aria-labelledby="usage-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="usage-title" className="panel-title">Call minutes this month</h2>
          <span className="text-sm text-ink-muted">{day(usage.periodStart)} to {day(usage.periodEnd)}</span>
        </div>
        <p className="mt-2 text-2xl font-medium tracking-tight">
          {Math.round(usage.used).toLocaleString('en-ZA')}
          <span className="ml-1 text-sm font-normal text-ink-muted">of {usage.included?.toLocaleString('en-ZA') ?? 'unlimited'} minutes</span>
        </p>
        {usage.included ? (
          <div className="vh-meter-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, usage.percent)} aria-label="Share of included minutes used" data-level={usage.percent >= 100 ? 'over' : usage.percent >= 80 ? 'high' : 'ok'}>
            <span style={{ width: `${Math.min(100, usage.percent)}%` }} />
          </div>
        ) : null}
        <p className="mt-2 text-sm text-ink-muted">
          {usage.overage > 0
            ? `${Math.round(usage.overage).toLocaleString('en-ZA')} minutes past your allowance, about ${money(Math.round(usage.overage * PER_MINUTE_OVERAGE_RATE_ZAR.total))} extra.`
            : usage.percent >= 80
              ? 'You’re close to this month’s allowance. A bigger plan includes more minutes.'
              : `${usage.percent}% used. Admins get an alert at 80%.`}
        </p>
      </section>

      {!ready && (
        <p data-rise className="mb-5 flex items-center gap-2 text-sm text-ink-muted">
          <Info size={16} className="shrink-0" />
          Payments aren’t switched on yet, so plans can’t be bought. <Link href="/dashboard/settings/setup" className="underline underline-offset-4 hover:text-ink">See setup</Link>
        </p>
      )}
      {ready && !PAYFAST_IS_LIVE && (
        <p data-rise className="mb-5 flex items-center gap-2 text-sm text-ink-muted">
          <Info size={16} className="shrink-0" />
          PayFast is in sandbox mode: checkout runs end to end with test cards and nothing is charged.
        </p>
      )}

      <div data-rise className="grid gap-4 md:grid-cols-3">
        {selfServe.map((tier) => {
          const isCurrent = tier.tier === plan && status === 'ACTIVE';
          const paying = status === 'ACTIVE' || status === 'PAST_DUE';
          const rank = (t: string) => PRICING_TIERS.findIndex((x) => x.tier === t);
          const action = isCurrent ? 'Your plan' : paying ? `${rank(tier.tier) > rank(plan) ? 'Upgrade' : 'Move'} to ${tier.label}` : `Choose ${tier.label}`;
          return (
            <div key={tier.tier} className={`panel flex flex-col p-5 ${tier.tier === 'GROWTH' ? 'ring-1 ring-orange-500/40' : ''}`}>
              <div className="flex items-center justify-between">
                <h3 className="panel-title">{tier.label}</h3>
                {tier.tier === 'GROWTH' && <span className="text-xs text-orange-600">Most chosen</span>}
              </div>
              <p className="mt-3 text-3xl font-medium tracking-tight">
                {money(tier.priceZarPerMonth!)}
                <span className="ml-1 text-sm font-normal text-ink-muted">a month</span>
              </p>
              <p className="mt-1 text-sm text-ink-muted">{tier.includedMinutes?.toLocaleString('en-ZA')} call minutes included</p>
              <ul className="mt-4 space-y-2 border-t border-line pt-4 text-sm text-ink-soft">
                {tier.features.map((f) => (
                  <li key={f} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-orange-500" />{f}</li>
                ))}
              </ul>
              <form action="/api/billing/checkout" method="POST" className="mt-auto pt-5">
                <input type="hidden" name="accountId" value={ws.accountId} />
                <input type="hidden" name="plan" value={tier.tier} />
                <button
                  type="submit"
                  className={`${tier.tier === 'GROWTH' ? 'btn-primary' : 'btn-ghost'} w-full justify-center disabled:pointer-events-none disabled:opacity-50`}
                  disabled={isCurrent || !ready || !canPay}
                >
                  {action}
                </button>
              </form>
            </div>
          );
        })}
      </div>

      {(status === 'ACTIVE' || status === 'PAST_DUE') && (
        <p data-rise className="mt-3 text-sm text-ink-muted">
          Changing plan starts the new one today at its full price and stops the old subscription, so you’re never charged for both.
        </p>
      )}

      <section data-rise className="panel mt-6 overflow-hidden" aria-labelledby="invoices-title">
        <div className="flex items-center justify-between gap-3 p-5 pb-3">
          <h2 id="invoices-title" className="panel-title">Invoices</h2>
          <span className="text-xs text-ink-muted">One for each payment PayFast confirms</span>
        </div>
        {invoices.length ? (
          <table className="data-table">
            <thead><tr><th>Number</th><th>Date</th><th>Plan</th><th className="text-right">Amount</th><th><span className="sr-only">Open</span></th></tr></thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="font-medium">{inv.number}</td>
                  <td>{day(inv.createdAt)}</td>
                  <td>{PRICING_TIERS.find((t) => t.tier === inv.plan)?.label ?? inv.plan}</td>
                  <td className="text-right tabular-nums">{money(inv.amountZar)}</td>
                  <td className="text-right"><Link href={`/dashboard/billing/invoices/${inv.id}`} className="inline-flex items-center gap-1 text-sm underline underline-offset-4">View<ArrowUpRight size={13} /></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="px-5 pb-5 text-sm text-ink-muted">No payments yet. Invoices appear here after each monthly payment.</p>
        )}
      </section>

      {canPay && (status === 'ACTIVE' || status === 'PAST_DUE') && (
        <form data-rise action={cancelPlan} className="panel mt-4 flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <h3 className="panel-title">Cancel your plan</h3>
            <p className="mt-0.5 text-sm text-ink-muted">Stops future payments. Your agents keep answering until {renews ?? 'the paid month ends'}.</p>
          </div>
          <button type="submit" className="btn-ghost">Cancel plan</button>
        </form>
      )}

      <div data-rise className="panel mt-4 flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h3 className="panel-title">Enterprise and resellers</h3>
          <p className="mt-0.5 text-sm text-ink-muted">Custom limits, dedicated capacity and white-label billing, set up with our team.</p>
        </div>
        <a href="mailto:hello@nzimasolutions.co.za?subject=VoiceHub%20Enterprise" className="btn-ghost">Email the team</a>
      </div>

      <p data-rise className="mt-4 text-xs text-ink-muted">
        Minutes past your allowance are billed at R{PER_MINUTE_OVERAGE_RATE_ZAR.total.toFixed(2)} a minute.
        {!canPay && ' Only an owner or admin can change the plan.'}
      </p>
    </div>
  );
}
