import type { CustomPlan } from '@prisma/client';
import { db } from './db';
import { notifyTeam } from './notify';
import { createInvoice } from './invoices';
import { logActivity } from './activity';

const cents = (n: number) => Math.round(n * 100) / 100;

/** The calendar month BillingUsage records it in (see the call events route). */
export function monthOf(date: Date) {
  return { start: new Date(date.getFullYear(), date.getMonth(), 1), end: new Date(date.getFullYear(), date.getMonth() + 1, 0) };
}

/**
 * What a month costs on negotiated terms: the monthly fee, plus the rate for
 * every minute past the fee's included minutes, never less than the minimum.
 */
export function customBill(plan: Pick<CustomPlan, 'ratePerMinute' | 'monthlyFeeZar' | 'minimumZar' | 'includedMinutes'>, minutes: number) {
  const billable = Math.max(0, cents(minutes) - plan.includedMinutes);
  const usage = cents(billable * plan.ratePerMinute);
  const subtotal = cents(plan.monthlyFeeZar + usage);
  const total = Math.max(subtotal, plan.minimumZar);
  return { minutes: cents(minutes), billable, usage, fee: plan.monthlyFeeZar, topUp: cents(total - subtotal), total: cents(total) };
}

/**
 * Called by the housekeeping run: on the first runs of each month, every
 * workspace on a custom plan gets one invoice for last month's minutes, due
 * on its agreed payment terms, and its admins are told.
 */
export async function issueCustomInvoices(now = new Date()) {
  const thisMonth = monthOf(now);
  const last = monthOf(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const plans = await db.customPlan.findMany({
    where: { startsAt: { lt: thisMonth.start }, account: { subscription: { plan: 'CUSTOM' } } },
  });
  let issued = 0;
  for (const plan of plans) {
    if (await issueInvoiceFor(plan, last, now)) issued++;
  }
  return issued;
}

/** One invoice for a month's minutes on these terms, unless that month already has one. */
export async function issueInvoiceFor(plan: CustomPlan, month: { start: Date; end: Date }, now = new Date()) {
  const already = await db.invoice.findFirst({ where: { accountId: plan.accountId, plan: 'CUSTOM', periodStart: month.start } });
  if (already) return null;
  const usage = await db.billingUsage.findFirst({ where: { accountId: plan.accountId, periodStart: month.start, periodEnd: month.end } });
  const bill = customBill(plan, usage?.minutesUsed ?? 0);
  if (bill.total <= 0) return null;
  const dueAt = new Date(now.getTime() + plan.paymentDays * 86_400_000);
  const invoice = await createInvoice({
    accountId: plan.accountId, plan: 'CUSTOM', amountZar: bill.total, periodStart: month.start, periodEnd: month.end,
    minutes: bill.minutes, ratePerMinute: plan.ratePerMinute, monthlyFeeZar: plan.monthlyFeeZar, includedMinutes: plan.includedMinutes, dueAt,
  });
  if (!invoice) return null;
  await logActivity(plan.accountId, null, 'custom_invoice_issued', { number: invoice.number, amount: bill.total });
  await notifyTeam({
    accountId: plan.accountId, kind: 'billing', minRole: 'ADMIN',
    title: `Invoice ${invoice.number}: R${bill.total.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}`,
    body: `${bill.minutes.toLocaleString('en-ZA')} call minutes. Due ${dueAt.toLocaleDateString('en-ZA', { day: 'numeric', month: 'long' })}; the payment details are on the invoice.`,
    href: `/dashboard/billing/invoices/${invoice.id}`,
  });
  return invoice;
}
