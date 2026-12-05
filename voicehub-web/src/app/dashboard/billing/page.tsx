import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ArrowUpRight, Check, CheckCircle, Info, WarningCircle } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { PRICING_TIERS, PER_MINUTE_OVERAGE_RATE_ZAR } from '@/lib/pricing';
import { PAYFAST_IS_LIVE, payfastReady, cancelPayfastSubscription } from '@/lib/payfast';
import { getPlan, getUsage } from '@/lib/plan';
import { customBill, monthOf } from '@/lib/customPlan';
import CustomPlanRequest from './CustomPlanRequest';
import { PAYG_RATE_ZAR, TOPUP_PACKS } from '@/lib/credit';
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
  topped_up: { tone: 'ok', text: 'Payment received. Your credit is added as soon as PayFast confirms it, usually within a minute.' },
  bad_amount: { tone: 'warn', text: 'Pick one of the top-up amounts shown.' },
  contact_sales: { tone: 'info', text: 'That plan is set up with our team. Email us and we’ll get you started.' },
  plan_cancelled: { tone: 'info', text: 'Your plan is cancelled. Nothing more is charged, and everything keeps working until the paid month ends.' },
  cancel_failed: { tone: 'warn', text: 'PayFast didn’t confirm the cancellation, so nothing changed. Try again in a minute, or email us and we’ll do it for you.' },
};

const money = (n: number) => `R${n.toLocaleString('en-ZA')}`;
const rand = (n: number) => `${n < 0 ? '−' : ''}R${Math.abs(n).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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
  const [subscription, usage, invoices, active, request] = await Promise.all([
    db.subscription.findUnique({ where: { accountId: ws.accountId } }),
    getUsage(ws.accountId),
    db.invoice.findMany({ where: { accountId: ws.accountId }, orderBy: { createdAt: 'desc' }, take: 24 }),
    getPlan(ws.accountId),
    db.planRequest.findFirst({ where: { accountId: ws.accountId, handledAt: null }, orderBy: { createdAt: 'desc' } }),
  ]);
  const custom = active.custom;
  const payg = subscription?.plan === 'PAYG' && !custom;
  const credit = subscription?.creditZar ?? 0;
  const ledger = payg ? await db.creditEntry.findMany({ where: { accountId: ws.accountId }, orderBy: { createdAt: 'desc' }, take: 8 }) : [];
  const estimate = custom ? customBill(custom, usage.used) : null;
  const nextInvoice = monthOf(new Date(usage.periodEnd.getTime() + 86_400_000)).start;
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
        <p className="page-lead">{custom ? 'Your negotiated plan: pay for the minutes you use, invoiced monthly.' : 'Monthly plans or pay as you go, in Rand through PayFast. Custom plans for high volumes.'}</p>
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
          <div className="mt-1 text-lg font-medium">{custom ? custom.name : current?.label ?? plan}</div>
        </div>
        <div>
          <div className="text-xs text-ink-muted">Status</div>
          <div className="mt-1 flex items-center gap-2 text-lg font-medium">
            <span className={`h-2 w-2 rounded-full ${status === 'ACTIVE' && !(payg && credit <= 0) ? 'bg-orange-500' : 'bg-ink-muted/40'}`} />
            {payg && credit <= 0 ? 'Out of credit' : STATUS_LABEL[status]}
          </div>
        </div>
        <div>
          <div className="text-xs text-ink-muted">{payg ? 'Call credit' : custom ? 'Next invoice' : status === 'CANCELLED' ? 'Plan ends' : 'Next payment'}</div>
          <div className="mt-1 text-lg font-medium">{payg ? rand(credit) : custom ? day(nextInvoice) : renews ?? '—'}</div>
        </div>
      </section>

      <section data-rise className="panel vh-meter mb-6 p-5" aria-labelledby="usage-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="usage-title" className="panel-title">Call minutes this month</h2>
          <span className="text-sm text-ink-muted">{day(usage.periodStart)} to {day(usage.periodEnd)}</span>
        </div>
        <p className="mt-2 text-2xl font-medium tracking-tight">
          {Math.round(usage.used).toLocaleString('en-ZA')}
          <span className="ml-1 text-sm font-normal text-ink-muted">{custom || payg ? 'minutes so far' : `of ${usage.included?.toLocaleString('en-ZA') ?? 'unlimited'} minutes`}</span>
        </p>
        {usage.included && !custom ? (
          <div className="vh-meter-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, usage.percent)} aria-label="Share of included minutes used" data-level={usage.percent >= 100 ? 'over' : usage.percent >= 80 ? 'high' : 'ok'}>
            <span style={{ width: `${Math.min(100, usage.percent)}%` }} />
          </div>
        ) : null}
        <p className="mt-2 text-sm text-ink-muted">
          {payg
            ? `${rand(Math.round(usage.used * PAYG_RATE_ZAR * 100) / 100)} of credit used this month at ${rand(PAYG_RATE_ZAR)} a minute.`
            : estimate
            ? `About ${rand(estimate.total)} so far this month at ${rand(custom!.ratePerMinute)} a minute. You’re invoiced for the month’s minutes on ${day(nextInvoice)}.`
            : usage.overage > 0
            ? `${Math.round(usage.overage).toLocaleString('en-ZA')} minutes past your allowance, about ${money(Math.round(usage.overage * PER_MINUTE_OVERAGE_RATE_ZAR.total))} extra.`
            : usage.percent >= 80
              ? 'You’re close to this month’s allowance. A bigger plan includes more minutes.'
              : `${usage.percent}% used. Admins get an alert at 80%.`}
        </p>
      </section>

      {custom && estimate && (
        <section data-rise className="panel mb-6 p-5" aria-labelledby="terms-title">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="terms-title" className="panel-title">Your agreed terms</h2>
            <span className="text-sm text-ink-muted">Pay as you go, invoiced monthly</span>
          </div>
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
            <div><dt className="text-ink-muted">Per call minute</dt><dd className="mt-0.5 text-lg font-medium tabular-nums">{rand(custom.ratePerMinute)}</dd></div>
            <div><dt className="text-ink-muted">Monthly fee</dt><dd className="mt-0.5 text-lg font-medium tabular-nums">{custom.monthlyFeeZar ? rand(custom.monthlyFeeZar) : 'None'}</dd></div>
            <div><dt className="text-ink-muted">Minimum a month</dt><dd className="mt-0.5 text-lg font-medium tabular-nums">{custom.minimumZar ? rand(custom.minimumZar) : 'None'}</dd></div>
            <div><dt className="text-ink-muted">Minutes in the fee</dt><dd className="mt-0.5 font-medium tabular-nums">{custom.includedMinutes ? custom.includedMinutes.toLocaleString('en-ZA') : 'None'}</dd></div>
            <div><dt className="text-ink-muted">Agents and numbers</dt><dd className="mt-0.5 font-medium">{custom.agents ?? 'Unlimited'} agents · {custom.numbers ?? 'unlimited'} numbers</dd></div>
            <div><dt className="text-ink-muted">Payment</dt><dd className="mt-0.5 font-medium">EFT, due {custom.paymentDays} days after the invoice</dd></div>
          </dl>
          <p className="mt-4 border-t border-line pt-4 text-sm text-ink-muted">
            This month so far: {estimate.minutes.toLocaleString('en-ZA')} minutes, about <span className="font-medium text-ink">{rand(estimate.total)}</span>
            {estimate.topUp > 0 ? ` (your ${rand(custom.minimumZar)} minimum applies)` : ''}. To change these terms, email us.
          </p>
        </section>
      )}

      {payg && (
        <section data-rise className="panel mb-6 p-5 md:p-6" aria-labelledby="credit-title">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="credit-title" className="panel-title">Call credit</h2>
            <span className="text-sm text-ink-muted">{rand(PAYG_RATE_ZAR)} a call minute · no monthly fee</span>
          </div>
          <p className="mt-2 text-3xl font-medium tracking-tight tabular-nums">{rand(credit)}
            <span className="ml-2 text-sm font-normal text-ink-muted">{credit > 0 ? `about ${Math.floor(credit / PAYG_RATE_ZAR).toLocaleString('en-ZA')} call minutes` : 'calls aren’t answered until you top up'}</span>
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {TOPUP_PACKS.map((amount, i) => (
              <form key={amount} action="/api/billing/checkout" method="POST">
                <input type="hidden" name="accountId" value={ws.accountId} />
                <input type="hidden" name="plan" value="PAYG" />
                <input type="hidden" name="amount" value={amount} />
                <button type="submit" className={`${i === 1 ? 'btn-primary' : 'btn-ghost'} btn-sm`} disabled={!ready || !canPay}>Top up {money(amount)}</button>
              </form>
            ))}
          </div>
          {ledger.length > 0 && (
            <ul className="mt-5 divide-y divide-[var(--vh-border)] border-t border-line text-sm">
              {ledger.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0 truncate">{e.kind === 'topup' ? 'Top-up' : e.kind === 'call' ? `Call, ${e.note ?? ''}` : e.note ?? 'Adjustment'}<span className="ml-2 text-ink-muted">{day(e.createdAt)}</span></span>
                  <span className={`shrink-0 tabular-nums ${e.amountZar > 0 ? 'text-orange-700' : ''}`}>{e.amountZar > 0 ? '+' : ''}{rand(e.amountZar)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-ink-muted">Low-balance alert below R50. Unused credit stays on your account. WhatsApp and web chat keep working at R0.</p>
        </section>
      )}

      {!ready && !custom && (
        <p data-rise className="mb-5 flex items-center gap-2 text-sm text-ink-muted">
          <Info size={16} className="shrink-0" />
          Payments aren’t switched on yet, so plans can’t be bought. <Link href="/dashboard/settings/setup" className="underline underline-offset-4 hover:text-ink">See setup</Link>
        </p>
      )}
      {ready && !PAYFAST_IS_LIVE && !custom && (
        <p data-rise className="mb-5 flex items-center gap-2 text-sm text-ink-muted">
          <Info size={16} className="shrink-0" />
          PayFast is in sandbox mode: checkout runs end to end with test cards and nothing is charged.
        </p>
      )}

      {!custom && <div data-rise className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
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
        <div className={`panel flex flex-col p-5 ${payg ? 'ring-1 ring-orange-500/40' : ''}`}>
          <div className="flex items-center justify-between">
            <h3 className="panel-title">Pay as you go</h3>
            <span className="text-xs text-orange-600">No monthly fee</span>
          </div>
          <p className="mt-3 text-3xl font-medium tracking-tight">
            {rand(PAYG_RATE_ZAR)}
            <span className="ml-1 text-sm font-normal text-ink-muted">a minute</span>
          </p>
          <p className="mt-1 text-sm text-ink-muted">Prepaid credit, used only when calls are answered</p>
          <ul className="mt-4 space-y-2 border-t border-line pt-4 text-sm text-ink-soft">
            {(PRICING_TIERS.find((t) => t.tier === 'PAYG')?.features ?? []).map((f) => (
              <li key={f} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-orange-500" />{f}</li>
            ))}
          </ul>
          <form action="/api/billing/checkout" method="POST" className="mt-auto grid gap-2 pt-5">
            <input type="hidden" name="accountId" value={ws.accountId} />
            <input type="hidden" name="plan" value="PAYG" />
            <label className="sr-only" htmlFor="payg-amount">Top-up amount</label>
            <select id="payg-amount" name="amount" defaultValue={500} className="w-full border px-3 py-2" disabled={!ready || !canPay}>
              {TOPUP_PACKS.map((amount) => <option key={amount} value={amount}>{money(amount)} · {Math.floor(amount / PAYG_RATE_ZAR)} min</option>)}
            </select>
            <button type="submit" className="btn-ghost w-full justify-center" disabled={!ready || !canPay}>{payg ? 'Top up' : 'Start with credit'}</button>
          </form>
        </div>
      </div>}
      {payg && (
        <p data-rise className="mt-3 text-sm text-ink-muted">Moving to a monthly plan keeps your unused credit for if you come back to pay as you go.</p>
      )}
      {!custom && !payg && (status === 'ACTIVE' || status === 'PAST_DUE') && (
        <p data-rise className="mt-3 text-sm text-ink-muted">Moving to pay as you go stops your monthly plan when the first top-up goes through.</p>
      )}

      {!custom && (
        <section data-rise className="panel mt-4 grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:p-6" aria-labelledby="custom-title">
          <div>
            <div className="flex items-center gap-2">
              <h3 id="custom-title" className="panel-title">Custom</h3>
              <span className="vh-count">Negotiated</span>
            </div>
            <p className="mt-3 text-3xl font-medium tracking-tight">Your rate<span className="ml-1 text-sm font-normal text-ink-muted">per minute</span></p>
            <p className="mt-1 text-sm text-ink-muted">For call centres and high volumes. We agree a rate with you, and you pay only for the minutes you use.</p>
            <ul className="mt-4 space-y-2 border-t border-line pt-4 text-sm text-ink-soft">
              {(PRICING_TIERS.find((t) => t.tier === 'CUSTOM')?.features ?? []).concat('Dedicated capacity and a custom SLA').map((f) => (
                <li key={f} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-orange-500" />{f}</li>
              ))}
            </ul>
          </div>
          <div>
            {request && <p className="mb-3 flex items-center gap-2 text-sm text-ink-soft"><Info size={16} className="shrink-0 text-ink-muted" />You asked on {day(request.createdAt)}. Our team will email you to agree terms.</p>}
            <CustomPlanRequest pending={request ? { monthlyMinutes: request.monthlyMinutes, seats: request.seats, message: request.message } : null} disabled={!canPay} />
          </div>
        </section>
      )}

      {!custom && !payg && (status === 'ACTIVE' || status === 'PAST_DUE') && (
        <p data-rise className="mt-3 text-sm text-ink-muted">
          Changing plan starts the new one today at its full price and stops the old subscription, so you’re never charged for both.
        </p>
      )}

      <section data-rise className="panel mt-6 overflow-hidden" aria-labelledby="invoices-title">
        <div className="flex items-center justify-between gap-3 p-5 pb-3">
          <h2 id="invoices-title" className="panel-title">Invoices</h2>
          <span className="text-xs text-ink-muted">{custom ? 'One for each month’s minutes' : 'One for each payment PayFast confirms'}</span>
        </div>
        {invoices.length ? (
          <div className="relative overflow-x-auto"><table className="data-table">
            <thead><tr><th>Number</th><th className="max-sm:hidden">Date</th><th className="max-sm:hidden">Plan</th><th>Status</th><th className="text-right">Amount</th><th><span className="sr-only">Open</span></th></tr></thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="whitespace-nowrap font-medium">{inv.number}</td>
                  <td className="whitespace-nowrap max-sm:hidden">{day(inv.createdAt)}</td>
                  <td className="max-sm:hidden">{PRICING_TIERS.find((t) => t.tier === inv.plan)?.label ?? inv.plan}</td>
                  <td>{inv.paidAt || !inv.dueAt ? 'Paid' : inv.dueAt < new Date() ? <span className="text-orange-700">Overdue</span> : `Due ${day(inv.dueAt)}`}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{rand(inv.amountZar)}</td>
                  <td className="text-right"><Link href={`/dashboard/billing/invoices/${inv.id}`} className="inline-flex items-center gap-1 text-sm underline underline-offset-4">View<ArrowUpRight size={13} /></Link></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ) : (
          <p className="px-5 pb-5 text-sm text-ink-muted">No payments yet. Invoices appear here after each monthly payment.</p>
        )}
      </section>

      {canPay && !custom && !payg && (status === 'ACTIVE' || status === 'PAST_DUE') && (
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
          <h3 className="panel-title">{custom ? 'Questions about your plan' : 'Resellers and agencies'}</h3>
          <p className="mt-0.5 text-sm text-ink-muted">{custom ? 'Change your rate, limits or payment terms with our team.' : 'White-label billing and revenue share, set up with our team.'}</p>
        </div>
        <a href="mailto:hello@nzimasolutions.co.za?subject=VoiceHub%20Enterprise" className="btn-ghost">Email the team</a>
      </div>

      {!custom && !payg && <p data-rise className="mt-4 text-xs text-ink-muted">
        Minutes past your allowance are billed at R{PER_MINUTE_OVERAGE_RATE_ZAR.total.toFixed(2)} a minute.
        {!canPay && ' Only an owner or admin can change the plan.'}
      </p>}
    </div>
  );
}
