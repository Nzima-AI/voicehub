import { db } from './db';
import { notifyTeam } from './notify';

/**
 * Pay as you go: R0.69 a call minute (about US$0.04), no monthly fee. A
 * minute costs us about R0.45-0.50 (AI ~R0.27 from the runtime's cost
 * tracker, Twilio's SA inbound $0.0107 ~R0.18), so the margin is thin on
 * purpose: volume over margin. Credit is bought by card in these amounts
 * and calls are deducted as they end.
 */
export const PAYG_RATE_ZAR = 0.69;
export const TOPUP_PACKS = [100, 250, 500, 1000] as const;
export const LOW_CREDIT_ZAR = 50;

const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * Moves a balance by `amountZar` and records why. The reference is unique,
 * so a payment or call reported twice changes the balance once; returns
 * null when it was already recorded.
 */
export async function moveCredit(accountId: string, amountZar: number, reference: string, kind: 'topup' | 'call' | 'adjust', note?: string) {
  try {
    return await db.$transaction(async (tx) => {
      const sub = await tx.subscription.upsert({
        where: { accountId },
        create: { accountId, plan: 'PAYG', status: 'ACTIVE', creditZar: cents(amountZar) },
        update: { creditZar: { increment: cents(amountZar) }, ...(kind === 'topup' ? { lowCreditWarnedAt: null } : {}) },
      });
      return tx.creditEntry.create({ data: { accountId, amountZar: cents(amountZar), balanceAfter: cents(sub.creditZar), kind, reference, note: note ?? null } });
    });
  } catch (err: any) {
    if (err?.code === 'P2002') return null;
    throw err;
  }
}

/** After a call on pay as you go: deduct its minutes, and warn once when the balance runs low or out. */
export async function chargeCall(accountId: string, callSid: string, minutes: number) {
  if (!callSid || !(minutes > 0)) return;
  const sub = await db.subscription.findUnique({ where: { accountId } });
  if (sub?.plan !== 'PAYG') return;
  const entry = await moveCredit(accountId, -minutes * PAYG_RATE_ZAR, `call:${callSid}`, 'call', `${cents(minutes).toLocaleString('en-ZA')} min at R${PAYG_RATE_ZAR.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}`);
  if (!entry) return;
  // one alert when the balance first drops below R50, and another when this call takes it to R0
  const before = cents(entry.balanceAfter - entry.amountZar);
  const out = entry.balanceAfter <= 0 && before > 0;
  const low = !out && entry.balanceAfter < LOW_CREDIT_ZAR && !sub.lowCreditWarnedAt;
  if (!out && !low) return;
  if (low) await db.subscription.update({ where: { accountId }, data: { lowCreditWarnedAt: new Date() } });
  await notifyTeam({
    accountId, kind: 'billing', minRole: 'ADMIN',
    title: out ? 'Your call credit has run out' : `Your call credit is low: R${entry.balanceAfter.toFixed(2)} left`,
    body: out
      ? 'New calls aren’t answered until you top up. WhatsApp and web chat keep working.'
      : `That’s about ${Math.floor(entry.balanceAfter / PAYG_RATE_ZAR)} call minutes. Top up under Billing so calls keep being answered.`,
    href: '/dashboard/billing',
  });
}

/** True when a pay-as-you-go workspace has no credit left to answer calls with. */
export async function outOfCredit(accountId: string) {
  const sub = await db.subscription.findUnique({ where: { accountId }, select: { plan: true, creditZar: true } });
  return sub?.plan === 'PAYG' && sub.creditZar <= 0;
}
