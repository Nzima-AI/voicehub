'use server';

import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';

export interface CommandResult {
  group: string;
  label: string;
  detail?: string;
  href: string;
}

/** ⌘K search across the active account's agents, conversations, tickets, leads and calls. */
export async function quickSearch(q: string): Promise<CommandResult[]> {
  const text = q.trim();
  if (text.length < 2) return [];
  const { accountId } = await getWorkspace();
  const contains = { contains: text, mode: 'insensitive' as const };
  // A local number typed with its leading 0 ("082 123") matches the stored +27 form.
  const raw = text.replace(/\D/g, '');
  const digits = raw.startsWith('0') ? `27${raw.slice(1)}` : raw;

  const [agents, tickets, leads, conversations, calls] = await Promise.all([
    db.agent.findMany({ where: { accountId, name: contains }, take: 4, select: { id: true, name: true, channels: true } }),
    db.supportTicket.findMany({
      where: { accountId, OR: [{ subject: contains }, { name: contains }, { phone: contains }] },
      take: 4, orderBy: { createdAt: 'desc' }, select: { id: true, subject: true, status: true, conversationId: true },
    }),
    db.lead.findMany({
      where: { accountId, OR: [{ name: contains }, { phone: contains }, { notes: contains }] },
      take: 4, orderBy: { createdAt: 'desc' }, select: { id: true, name: true, phone: true, stage: true },
    }),
    digits.length >= 3
      ? db.conversation.findMany({
          where: { accountId, externalContactId: { contains: digits } },
          take: 4, orderBy: { updatedAt: 'desc' }, select: { id: true, channel: true, externalContactId: true, status: true },
        })
      : Promise.resolve([]),
    digits.length >= 3
      ? db.call.findMany({
          where: { accountId, OR: [{ fromNumber: { contains: digits } }, { toNumber: { contains: digits } }] },
          take: 4, orderBy: { createdAt: 'desc' }, select: { id: true, fromNumber: true, createdAt: true },
        })
      : Promise.resolve([]),
  ]);

  return [
    ...agents.map((a) => ({ group: 'Agents', label: a.name, detail: a.channels.join(' · ').toLowerCase(), href: `/dashboard/agents/${a.id}` })),
    ...conversations.map((c) => ({
      group: 'Conversations',
      label: c.channel === 'WHATSAPP' ? `+${c.externalContactId}` : `Visitor ${c.externalContactId.slice(-6)}`,
      detail: c.status === 'HUMAN' ? 'Needs a person' : c.status === 'AI' ? 'With the AI' : 'Closed',
      href: `/dashboard/conversations/${c.id}`,
    })),
    ...calls.map((c) => ({ group: 'Calls', label: c.fromNumber ?? 'Unknown caller', detail: c.createdAt.toLocaleString('en-ZA'), href: `/dashboard/calls/${c.id}` })),
    ...tickets.map((t) => ({
      group: 'Tickets', label: t.subject, detail: t.status.replace('_', ' ').toLowerCase(),
      href: t.conversationId ? `/dashboard/conversations/${t.conversationId}` : '/dashboard/tickets',
    })),
    ...leads.map((l) => ({ group: 'Leads', label: l.name ?? l.phone ?? 'Unnamed lead', detail: l.stage, href: '/dashboard/leads' })),
  ];
}
