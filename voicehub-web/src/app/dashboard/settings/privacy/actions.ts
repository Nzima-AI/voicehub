'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { logActivity } from '@/lib/activity';
import { deleteTwilioRecording, findCustomerRecords, normaliseContact, RETENTION_CHOICES } from '@/lib/privacy';

export interface EraseResult { ok?: string; error?: string }

async function admin() {
  const w = await getWorkspace();
  if (!w.can('ADMIN')) throw new Error('Only an owner or admin can change privacy settings.');
  return w;
}

export async function setRetention(form: FormData) {
  const w = await admin();
  const raw = String(form.get('days') ?? '');
  const days = raw === 'keep' ? null : Number(raw);
  if (days !== null && !(RETENTION_CHOICES as readonly number[]).includes(days)) return;
  await db.account.update({ where: { id: w.accountId }, data: { retentionDays: days } });
  await logActivity(w.accountId, w.email, 'retention_changed', { days: days ?? 'keep' });
  revalidatePath('/dashboard/settings/privacy');
}

/** A POPIA deletion request: removes every conversation, call, recording, lead and ticket for one contact. */
export async function eraseCustomer(_: EraseResult, form: FormData): Promise<EraseResult> {
  const w = await admin();
  const contact = String(form.get('contact') ?? '');
  if (normaliseContact(String(form.get('confirm') ?? '')) !== normaliseContact(contact)) return { error: 'Type the number again in the second box to confirm.' };
  const found = await findCustomerRecords(w.accountId, contact);
  if (!found) return { error: 'Enter a full phone number or WhatsApp number.' };
  const total = found.conversations.length + found.calls.length + found.leads.length + found.tickets.length;
  if (!total) return { error: 'Nothing is stored for that number.' };

  for (const c of found.calls) if (c.recordingSid) await deleteTwilioRecording(c.recordingSid);
  const callIds = found.calls.map((c) => c.id);
  await db.$transaction([
    db.supportTicket.deleteMany({ where: { accountId: w.accountId, id: { in: found.tickets.map((t) => t.id) } } }),
    db.lead.deleteMany({ where: { accountId: w.accountId, OR: [{ id: { in: found.leads.map((l) => l.id) } }, { callId: { in: callIds } }] } }),
    db.call.deleteMany({ where: { accountId: w.accountId, id: { in: callIds } } }),
    db.conversation.deleteMany({ where: { accountId: w.accountId, id: { in: found.conversations.map((c) => c.id) } } }),
  ]);
  // the log keeps that a deletion happened, not the number itself
  await logActivity(w.accountId, w.email, 'customer_data_deleted', { records: total, contact: `…${found.contact.slice(-4)}` });
  revalidatePath('/dashboard', 'layout');
  return { ok: `Deleted ${total} ${total === 1 ? 'record' : 'records'} for that number.` };
}
