'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { sendEmail } from '@/lib/email';
import { staffEmails } from '@/lib/staff';
import { appUrl } from '@/lib/signedLinks';
import { logActivity } from '@/lib/activity';

export type RequestResult = { ok?: string; error?: string };

const whole = (v: FormDataEntryValue | null, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : null;
};

/** A workspace asks our team for negotiated pay-as-you-go terms; one open request each. */
export async function requestCustomPlan(_: RequestResult, form: FormData): Promise<RequestResult> {
  const ws = await getWorkspace();
  if (!ws.can('ADMIN')) return { error: 'Only an owner or admin of this workspace can ask for a custom plan.' };
  const monthlyMinutes = whole(form.get('minutes'), 10_000_000);
  const seats = whole(form.get('seats'), 100_000);
  const message = String(form.get('message') ?? '').trim().slice(0, 1000) || null;
  if (!monthlyMinutes && !message) return { error: 'Give a rough number of call minutes a month, or tell us a little about your team.' };

  const open = await db.planRequest.findFirst({ where: { accountId: ws.accountId, handledAt: null } });
  if (open) await db.planRequest.update({ where: { id: open.id }, data: { monthlyMinutes, seats, message, requestedBy: ws.email } });
  else await db.planRequest.create({ data: { accountId: ws.accountId, requestedBy: ws.email, monthlyMinutes, seats, message } });
  await logActivity(ws.accountId, ws.email, 'custom_plan_requested', { monthlyMinutes, seats });

  await Promise.all(staffEmails().map((to) => sendEmail({
    to, replyTo: ws.email,
    subject: `Custom plan request: ${ws.accountName}`,
    text: [
      `${ws.name ?? ws.email} (${ws.email}) asked for a custom plan for ${ws.accountName}.`,
      monthlyMinutes ? `About ${monthlyMinutes.toLocaleString('en-ZA')} call minutes a month.` : null,
      seats ? `${seats.toLocaleString('en-ZA')} agents or seats.` : null,
      message ? `\n${message}\n` : null,
      `Set their terms: ${appUrl()}/dashboard/staff?account=${ws.accountId}`,
    ].filter(Boolean).join('\n'),
  })));
  revalidatePath('/dashboard/billing');
  return { ok: open ? 'Updated. Our team has your new numbers and will be in touch within one working day.' : 'Sent. Our team will email you within one working day to agree a rate.' };
}
