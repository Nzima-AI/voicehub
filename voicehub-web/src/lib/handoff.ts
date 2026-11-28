import { db } from './db';
import { logActivity } from './activity';

export const HANDOFF_REPLY =
  "I'm passing you to one of our team members now — they'll reply right here as soon as they can.";

/**
 * Moves a WhatsApp/webchat conversation from the AI to a person: pauses AI
 * replies (status HUMAN) and raises a ticket linked to the thread so it shows
 * up on /dashboard/tickets as well as /dashboard/conversations. Idempotent —
 * a conversation already with a person keeps its existing ticket.
 */
export async function handOffConversation({
  conversationId,
  accountId,
  reason,
  name,
  phone,
  priority = 'NORMAL',
}: {
  conversationId: string;
  accountId: string;
  reason: string;
  name?: string | null;
  phone?: string | null;
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
}) {
  const conversation = await db.conversation.findFirst({ where: { id: conversationId, accountId } });
  if (!conversation) return null;

  if (conversation.status === 'HUMAN') {
    const existing = await db.supportTicket.findFirst({
      where: { conversationId, accountId, status: { not: 'RESOLVED' } },
      orderBy: { createdAt: 'desc' },
    });
    if (existing) return existing;
  }

  await db.conversation.update({
    where: { id: conversationId },
    data: { status: 'HUMAN', handoffReason: reason, handedOffAt: new Date() },
  });

  await logActivity(accountId, null, 'conversation_handed_over', { reason, contact: conversation.externalContactId });

  const channelLabel = conversation.channel === 'WHATSAPP' ? 'WhatsApp' : 'Web chat';
  return db.supportTicket.create({
    data: {
      accountId,
      conversationId,
      name: name ?? null,
      phone: phone ?? (conversation.channel === 'WHATSAPP' ? `+${conversation.externalContactId}` : null),
      subject: `${channelLabel} handover: ${reason}`.slice(0, 200),
      description: reason,
      priority,
    },
  });
}

/** True if the message contains one of the agent's escalation trigger phrases (shared with voice). */
export function matchesTriggerPhrase(escalation: unknown, text: string): boolean {
  const phrases: string[] = (escalation as any)?.trigger_phrases ?? [];
  const lower = text.toLowerCase();
  return phrases.some((p) => p && lower.includes(p.toLowerCase()));
}
