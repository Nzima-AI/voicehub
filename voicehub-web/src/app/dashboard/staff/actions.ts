'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/staff';
import { cancelPayfastSubscription } from '@/lib/payfast';
import { issueInvoiceFor, monthOf } from '@/lib/customPlan';
import { notifyTeam } from '@/lib/notify';
import { logActivity } from '@/lib/activity';

export type TermsResult = { ok?: string; error?: string };

const amount = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? '').replace(/[\s,R]/g, ''));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
};
const count = (v: FormDataEntryValue | null) => {
  const raw = String(v ?? '').trim();
  if (!raw) return null; // blank = unlimited
  const n = Math.round(Number(raw));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

/**
 * Puts a workspace on negotiated pay-as-you-go terms (or changes them). Any
 * PayFast subscription is stopped first, so the customer is never billed twice.
 */
export async function saveCustomPlan(_: TermsResult, form: FormData): Promise<TermsResult> {
  const staff = await requireStaff();
  const accountId = String(form.get('accountId') ?? '');
  const account = await db.account.findUnique({ where: { id: accountId }, include: { subscription: true, customPlan: true } });
  if (!account) return { error: 'That workspace no longer exists.' };

  const ratePerMinute = amount(form.get('rate'));
  const monthlyFeeZar = amount(form.get('fee')) ?? 0;
  const minimumZar = amount(form.get('minimum')) ?? 0;
  const includedMinutes = count(form.get('included')) ?? 0;
  const agents = count(form.get('agents'));
  const numbers = count(form.get('numbers'));
  const paymentDays = count(form.get('days'));
  const name = String(form.get('name') ?? '').trim().slice(0, 60) || 'Custom';
  const notes = String(form.get('notes') ?? '').trim().slice(0, 2000) || null;
  const startsAt = new Date(String(form.get('starts') ?? ''));
  if (!ratePerMinute || ratePerMinute > 100) return { error: 'Give a per-minute rate in Rand, for example 0.85.' };
  if (agents === undefined || numbers === undefined) return { error: 'Agents and numbers take a whole number, or blank for unlimited.' };
  if (!paymentDays || paymentDays > 120) return { error: 'Payment terms are a number of days, 1 to 120.' };
  if (Number.isNaN(startsAt.getTime())) return { error: 'Pick the date billing starts.' };

  const sub = account.subscription;
  if (sub?.payfastToken && sub.plan !== 'CUSTOM' && sub.status !== 'CANCELLED') {
    const stopped = await cancelPayfastSubscription(sub.payfastToken);
    if (!stopped.ok) return { error: `PayFast didn’t stop their card subscription (${stopped.reason}), so nothing changed. Try again, or cancel it in PayFast first.` };
  }

  const terms = {
    name, ratePerMinute, monthlyFeeZar, minimumZar, includedMinutes, agents, numbers, paymentDays, notes,
    startsAt: monthOf(startsAt).start, updatedBy: staff.email,
    whatsapp: form.get('whatsapp') === 'on', campaigns: form.get('campaigns') === 'on',
  };
  await db.customPlan.upsert({ where: { accountId }, create: { accountId, ...terms }, update: terms });
  await db.subscription.upsert({
    where: { accountId },
    create: { accountId, plan: 'CUSTOM', status: 'ACTIVE' },
    update: { plan: 'CUSTOM', status: 'ACTIVE', payfastToken: null, currentPeriodEnd: null, cancelAtPeriodEnd: false },
  });
  await db.planRequest.updateMany({ where: { accountId, handledAt: null }, data: { handledAt: new Date() } });
  await logActivity(accountId, staff.email, account.customPlan ? 'custom_plan_changed' : 'custom_plan_started', { ratePerMinute, monthlyFeeZar, minimumZar });
  await notifyTeam({
    accountId, kind: 'billing', minRole: 'ADMIN',
    title: account.customPlan ? 'Your plan’s terms were updated' : 'Your custom plan is ready',
    body: `R${ratePerMinute.toFixed(2)} a call minute${monthlyFeeZar ? ` plus R${monthlyFeeZar.toLocaleString('en-ZA')} a month` : ''}, invoiced monthly. See Billing for the details.`,
    href: '/dashboard/billing',
  });
  revalidatePath('/dashboard/staff');
  return { ok: `${account.name} is on ${name}${account.customPlan ? ' with the new terms' : ''}.` };
}

/** Takes a workspace off its custom plan: invoices the month so far, then they choose a plan under Billing. */
export async function endCustomPlan(form: FormData) {
  const staff = await requireStaff();
  const accountId = String(form.get('accountId') ?? '');
  const plan = await db.customPlan.findUnique({ where: { accountId } });
  if (!plan) return;
  await issueInvoiceFor(plan, monthOf(new Date()));
  await db.customPlan.delete({ where: { accountId } });
  // a week to choose a plan before the agents stop answering
  await db.subscription.update({ where: { accountId }, data: { plan: 'STARTER', status: 'CANCELLED', currentPeriodEnd: new Date(Date.now() + 7 * 86_400_000) } });
  await logActivity(accountId, staff.email, 'custom_plan_ended', {});
  await notifyTeam({
    accountId, kind: 'billing', minRole: 'ADMIN',
    title: 'Your custom plan has ended',
    body: 'Choose a plan under Billing within 7 days to keep your agents answering. This month’s minutes so far are on a final invoice.',
    href: '/dashboard/billing',
  });
  revalidatePath('/dashboard/staff');
}

export async function markInvoicePaid(form: FormData) {
  const staff = await requireStaff();
  const id = String(form.get('invoiceId') ?? '');
  const invoice = await db.invoice.update({ where: { id }, data: { paidAt: new Date() } });
  await logActivity(invoice.accountId, staff.email, 'invoice_paid', { number: invoice.number });
  revalidatePath('/dashboard/staff');
}

export async function closeRequest(form: FormData) {
  await requireStaff();
  await db.planRequest.update({ where: { id: String(form.get('requestId') ?? '') }, data: { handledAt: new Date() } });
  revalidatePath('/dashboard/staff');
}
