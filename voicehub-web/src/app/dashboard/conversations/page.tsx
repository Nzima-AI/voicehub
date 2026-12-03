import Link from 'next/link';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { ChatTurn } from '@/lib/textChatEngine';
import { contactLabel, timeAgo } from '@/components/ConversationStatusBadge';
import InteractionDesk from '@/components/insights/InteractionDesk';

const VIEWS = {
  human: { label: 'Needs a person', where: { status: 'HUMAN' as const } },
  ai: { label: 'With the AI', where: { status: 'AI' as const } },
  closed: { label: 'Closed', where: { status: 'CLOSED' as const } },
  all: { label: 'All', where: {} },
};

export default async function ConversationsPage({ searchParams }: { searchParams: { view?: string } }) {
  const { accountId } = await getWorkspace();
  const viewKey = Object.prototype.hasOwnProperty.call(VIEWS, searchParams.view ?? 'human') ? (searchParams.view ?? 'human') : 'human';
  const view = VIEWS[viewKey as keyof typeof VIEWS];

  const [conversations, counts] = await Promise.all([
    db.conversation.findMany({
      where: { accountId, ...view.where },
      include: { agent: { select: { name: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    }),
    db.conversation.groupBy({ by: ['status'], where: { accountId }, _count: { _all: true } }),
  ]);
  const count = (s?: string) => (s ? counts.find((c) => c.status === s)?._count._all ?? 0 : counts.reduce((n, c) => n + c._count._all, 0));
  const statusOf: Record<string, string | undefined> = { human: 'HUMAN', ai: 'AI', closed: 'CLOSED', all: undefined };

  return (
    <div>
      <div data-rise className="mb-6">
        <h1 className="page-title">Conversations</h1>
        <p className="page-lead">
          Review WhatsApp and web chat transcripts, and open a conversation to handle a handover.
        </p>
      </div>

      <div data-rise className="mb-4 flex flex-wrap gap-2">
        {Object.entries(VIEWS).map(([key, v]) => (
          <Link
            key={key}
            href={`/dashboard/conversations?view=${key}`}
            className={`chip border px-3 py-1.5 text-[13px] ${key === viewKey ? 'border-teal-900 bg-teal-900 text-white' : 'border-line bg-white text-ink-soft hover:border-ink/20'}`}
          >
            {v.label}<span className={`tabular-nums ${key === viewKey ? 'text-white/60' : 'text-ink-muted'}`}>{count(statusOf[key])}</span>
          </Link>
        ))}
      </div>

      <div data-rise data-tour="conversations">
        <InteractionDesk key={viewKey} kind="Conversations" records={conversations.map((conversation) => ({
          id: conversation.id,
          customer: contactLabel(conversation.channel, conversation.externalContactId),
          date: timeAgo(conversation.updatedAt),
          channel: conversation.channel === 'WHATSAPP' ? 'WhatsApp' : 'Web chat',
          status: { AI: 'With agent', HUMAN: 'Needs a person', CLOSED: 'Closed' }[conversation.status],
          agent: conversation.agent.name,
          reason: conversation.handoffReason,
          href: `/dashboard/conversations/${conversation.id}`,
          turns: ((conversation.turns as unknown as ChatTurn[]) ?? []).map((turn) => ({
            text: turn.text, speaker: turn.role === 'user' ? 'Customer' : turn.role === 'staff' ? 'Team' : 'Agent',
          })),
        }))} />
      </div>
    </div>
  );
}
