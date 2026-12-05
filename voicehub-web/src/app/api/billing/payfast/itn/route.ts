import { NextRequest } from 'next/server';
import { verifyPayfastItnSignature, isValidPayfastSourceIp, confirmItnWithPayfast, isOwnMerchant, cancelPayfastSubscription } from '@/lib/payfast';
import { notifyTeam } from '@/lib/notify';
import { logActivity } from '@/lib/activity';
import { PRICING_TIERS } from '@/lib/pricing';
import { db } from '@/lib/db';
import { createInvoice } from '@/lib/invoices';
import { moveCredit, TOPUP_PACKS } from '@/lib/credit';
import { checkRateLimit } from '@/lib/rateLimit';
import { PlanTier } from '@prisma/client';

/**
 * PayFast POSTs form-encoded data here after a successful (or failed)
 * payment. Three independent checks before this is trusted enough to touch
 * billing state — signature, source IP, and PayFast's own validate
 * round-trip — all three are part of PayFast's own integration guide, not
 * extra caution on our part.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const payload: Record<string, string> = {};
  new URLSearchParams(rawBody).forEach((value, key) => { payload[key] = value; });

  // 1. Signature check.
  console.log('[payfast-itn] received', { payment_status: payload.payment_status, m_payment_id: payload.m_payment_id, fields: Object.keys(payload).length });
  if (!verifyPayfastItnSignature(payload)) {
    console.error('[payfast-itn] rejected: signature mismatch');
    return new Response('Invalid signature', { status: 403 });
  }

  // 2. Source IP check — resolves PayFast's published hostnames and confirms
  // this request actually came from one of their servers.
  const sourceIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? req.ip ?? '';
  if (!(await isValidPayfastSourceIp(sourceIp))) {
    console.error('[payfast-itn] rejected: source IP', sourceIp);
    return new Response('Untrusted source IP', { status: 403 });
  }

  // 3. Validate round-trip — post the exact payload back to PayFast and
  // require a literal "VALID" response. Catches a replayed/forged request
  // built from a leaked passphrase that would otherwise pass check #1.
  if (!(await confirmItnWithPayfast(rawBody))) {
    console.error('[payfast-itn] rejected: PayFast validate did not return VALID');
    return new Response('PayFast validate check failed', { status: 403 });
  }

  const accountId = payload.m_payment_id;

  // Defense-in-depth, not the primary defense — the three checks above
  // already restrict genuine callers to PayFast's own servers with a
  // correct signature. This just caps how many times billing state can be
  // touched for one account in a short window, in case any of those three
  // is ever bypassed (e.g. a compromised passphrase).
  const rateCheck = await checkRateLimit(`payfast_itn:${accountId}`, { limit: 10, windowMs: 60 * 60 * 1000 });
  if (!rateCheck.allowed) {
    return new Response('Rate limited', { status: 429 });
  }

  // The notification must be for our merchant account and a real workspace.
  if (!isOwnMerchant(payload.merchant_id)) {
    console.error('[payfast-itn] rejected: merchant id does not match');
    return new Response('Unknown merchant', { status: 400 });
  }
  const account = await db.account.findUnique({ where: { id: accountId }, select: { id: true } });
  if (!account) {
    console.error('[payfast-itn] rejected: unknown account', accountId);
    return new Response('Unknown account', { status: 400 });
  }

  const paymentStatus = payload.payment_status; // "COMPLETE" | "FAILED" | "CANCELLED"

  // A pay-as-you-go top-up is a once-off payment: it adds credit and moves the workspace onto pay as you go.
  if (payload.custom_str1 === 'PAYG') {
    if (paymentStatus !== 'COMPLETE') return new Response('OK', { status: 200 });
    const paid = Number(payload.amount_gross);
    if (!(TOPUP_PACKS as readonly number[]).some((pack) => Math.abs(pack - paid) <= 0.01) || !payload.pf_payment_id) {
      console.error('[payfast-itn] top-up amount mismatch', { accountId, paid });
      return new Response('Amount does not match a top-up', { status: 400 });
    }
    const previous = await db.subscription.findUnique({ where: { accountId } });
    const entry = await moveCredit(accountId, paid, `payfast:${payload.pf_payment_id}`, 'topup', 'Card top-up through PayFast');
    if (!entry) return new Response('OK', { status: 200 }); // already credited
    await db.subscription.update({ where: { accountId }, data: { plan: 'PAYG', status: 'ACTIVE', payfastToken: null, currentPeriodEnd: null, cancelAtPeriodEnd: false } });
    const now = new Date();
    await createInvoice({ accountId, plan: 'PAYG', amountZar: paid, payfastPaymentId: payload.pf_payment_id, periodStart: now, periodEnd: now, paidAt: now });
    await logActivity(accountId, null, 'credit_topped_up', { amount: paid, balance: entry.balanceAfter });
    // moving off a monthly plan: stop its card subscription so it isn't charged again
    if (previous?.payfastToken && previous.plan !== 'PAYG' && previous.status !== 'CANCELLED') {
      const stopped = await cancelPayfastSubscription(previous.payfastToken);
      if (!stopped.ok) {
        await notifyTeam({
          accountId, kind: 'billing', minRole: 'OWNER',
          title: 'Your old plan’s PayFast subscription is still running',
          body: `You’re now on pay as you go, but we couldn’t stop the monthly subscription (${stopped.reason}). Cancel it in your PayFast account or email us.`,
          href: '/dashboard/billing',
        });
      }
    }
    return new Response('OK', { status: 200 });
  }
  const tier = PRICING_TIERS.find((t) => t.tier === payload.custom_str1 && t.priceZarPerMonth !== null);

  if (paymentStatus === 'COMPLETE') {
    // The amount paid must be the plan's price, so an edited checkout link
    // can't buy Business for the price of Starter.
    const paid = Number(payload.amount_gross);
    if (!tier || !Number.isFinite(paid) || Math.abs(paid - tier.priceZarPerMonth!) > 0.01) {
      console.error('[payfast-itn] amount or plan mismatch', { accountId, plan: payload.custom_str1, paid });
      return new Response('Amount does not match the plan', { status: 400 });
    }

    const periodStart = new Date();
    const currentPeriodEnd = new Date();
    currentPeriodEnd.setMonth(currentPeriodEnd.getMonth() + 1);

    // PayFast resends an ITN until it gets a 200; a payment already on file is done.
    if (payload.pf_payment_id && await db.invoice.findUnique({ where: { payfastPaymentId: payload.pf_payment_id } })) {
      return new Response('OK', { status: 200 });
    }
    const previous = await db.subscription.findUnique({ where: { accountId } });

    console.log('[payfast-itn] plan activated', { accountId, plan: tier.tier });
    await db.subscription.upsert({
      where: { accountId },
      create: {
        accountId,
        plan: tier.tier as PlanTier,
        status: 'ACTIVE',
        payfastToken: payload.token ?? null,
        currentPeriodEnd,
      },
      update: {
        plan: tier.tier as PlanTier,
        status: 'ACTIVE',
        payfastToken: payload.token ?? undefined,
        currentPeriodEnd,
        cancelAtPeriodEnd: false,
      },
    });
    await createInvoice({ accountId, plan: tier.tier as PlanTier, amountZar: paid, payfastPaymentId: payload.pf_payment_id || null, periodStart, periodEnd: currentPeriodEnd, paidAt: new Date() });

    // A plan change is a new subscription: stop the old one so the card isn't charged twice.
    if (previous?.payfastToken && payload.token && previous.payfastToken !== payload.token) {
      const stopped = await cancelPayfastSubscription(previous.payfastToken);
      if (!stopped.ok) {
        await notifyTeam({
          accountId, kind: 'billing', minRole: 'OWNER',
          title: 'Your old plan’s PayFast subscription is still running',
          body: `We moved you to ${tier.label}, but couldn’t stop the previous subscription (${stopped.reason}). Cancel it in your PayFast account or email us.`,
          href: '/dashboard/billing',
        });
      }
    }
  } else if (paymentStatus === 'CANCELLED') {
    // The subscription was cancelled at PayFast; the plan runs to the end of the paid month.
    // A cancelled old token after a plan change is expected and leaves the new plan alone.
    await db.subscription.updateMany({ where: { accountId, OR: [{ payfastToken: payload.token || undefined }, { payfastToken: null }] }, data: { status: 'CANCELLED', cancelAtPeriodEnd: true } });
  } else if (paymentStatus === 'FAILED') {
    await db.subscription.updateMany({ where: { accountId, status: 'ACTIVE' }, data: { status: 'PAST_DUE' } });
    await notifyTeam({
      accountId, kind: 'billing', minRole: 'ADMIN',
      title: 'Your VoiceHub payment didn’t go through',
      body: 'PayFast couldn’t take this month’s payment. Update your card in PayFast, or choose your plan again under Billing, to keep your agents answering.',
      href: '/dashboard/billing',
    });
    await logActivity(accountId, null, 'payment_failed');
  }

  // PayFast expects a bare 200 OK, not a JSON body.
  return new Response('OK', { status: 200 });
}
