import { db } from './db';
import { notifyTeam } from './notify';
import { retryDueDeliveries } from './webhooks';
import { applyRetention } from './privacy';
import { issueCustomInvoices } from './customPlan';
import { contactLabel } from '@/components/ConversationStatusBadge';
import type { ChatTurn } from './textChatEngine';

/**
 * The 5-minute housekeeping run (called by the scheduled dial-tick job):
 * alerts the team about customers who have waited past the workspace's
 * response target, retries webhook deliveries whose wait is over, and
 * removes records older than each workspace's retention period, and issues
 * last month's invoices to workspaces on custom plans.
 */
export async function runHousekeeping() {
  // A customer is waiting when the thread is with a person and the last message is theirs.
  const waiting = await db.conversation.findMany({
    where: { status: 'HUMAN' },
    select: { id: true, accountId: true, channel: true, externalContactId: true, turns: true, slaAlertedAt: true, account: { select: { handoverSlaMinutes: true } } },
    take: 500,
  });
  let alerted = 0;
  for (const c of waiting) {
    const turns = (c.turns as unknown as ChatTurn[]) ?? [];
    const last = turns[turns.length - 1];
    if (!last || last.role !== 'user') continue;
    const waitedMin = (Date.now() - last.t) / 60_000;
    if (waitedMin < c.account.handoverSlaMinutes) continue;
    if (c.slaAlertedAt && c.slaAlertedAt.getTime() >= last.t) continue; // already told about this message
    await db.conversation.update({ where: { id: c.id }, data: { slaAlertedAt: new Date() } });
    await notifyTeam({
      accountId: c.accountId, kind: 'sla',
      title: `${contactLabel(c.channel, c.externalContactId)} has waited ${Math.round(waitedMin)} minutes`,
      body: 'Nobody has replied yet. Open the conversation to answer or assign it.',
      href: `/dashboard/conversations/${c.id}`,
    });
    alerted++;
  }

  const retried = await retryDueDeliveries();
  const expired = await applyRetention();
  const invoiced = await issueCustomInvoices();
  return { alerted, retried, expired, invoiced };
}
