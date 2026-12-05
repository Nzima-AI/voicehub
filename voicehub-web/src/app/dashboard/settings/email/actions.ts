'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { logActivity } from '@/lib/activity';
import { newInboxKey } from '@/lib/emailInbox';

const PATH = '/dashboard/settings/email';

async function admin() {
  const w = await getWorkspace();
  if (!w.can('ADMIN')) throw new Error('Only an owner or admin can change the email inbox.');
  return w;
}

export async function saveInbox(form: FormData) {
  const w = await admin();
  const agentId = String(form.get('agentId') ?? '');
  const agent = await db.agent.findFirst({ where: { id: agentId, accountId: w.accountId }, select: { id: true } });
  if (!agent) return;
  const current = await db.account.findUniqueOrThrow({ where: { id: w.accountId }, select: { inboundEmailKey: true } });
  await db.account.update({
    where: { id: w.accountId },
    data: { emailAgentId: agent.id, emailAutoReply: form.get('autoReply') === 'on', inboundEmailKey: current.inboundEmailKey ?? newInboxKey() },
  });
  await logActivity(w.accountId, w.email, 'email_inbox_saved', {});
  revalidatePath(PATH);
}

/** A new address; mail to the old one stops arriving. */
export async function newAddress() {
  const w = await admin();
  await db.account.update({ where: { id: w.accountId }, data: { inboundEmailKey: newInboxKey() } });
  await logActivity(w.accountId, w.email, 'email_inbox_saved', { newAddress: true });
  revalidatePath(PATH);
}

export async function turnOffInbox() {
  const w = await admin();
  await db.account.update({ where: { id: w.accountId }, data: { inboundEmailKey: null } });
  await logActivity(w.accountId, w.email, 'email_inbox_off', {});
  revalidatePath(PATH);
}
