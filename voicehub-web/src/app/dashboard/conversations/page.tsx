import Link from 'next/link';
import TabLink from '@/components/TabLink';
import { UserFocus, UserCircleCheck, Robot, CheckCircle, ChatsCircle } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { ChatTurn } from '@/lib/textChatEngine';
import { contactLabel, timeAgo, channelLabel } from '@/components/ConversationStatusBadge';
import InteractionDesk, { type Interaction } from '@/components/insights/InteractionDesk';

const VIEW_ICONS = { human: UserFocus, mine: UserCircleCheck, ai: Robot, closed: CheckCircle, all: ChatsCircle };

const VIEWS = {
  human: { label: 'Needs a person', where: { status: 'HUMAN' as const } },
  mine: { label: 'Assigned to me', where: {} },
  ai: { label: 'With the AI', where: { status: 'AI' as const } },
  closed: { label: 'Closed', where: { status: 'CLOSED' as const } },
  all: { label: 'All', where: {} },
};

export default async function ConversationsPage({ searchParams }: { searchParams: { view?: string } }) {
  const { accountId, userId } = await getWorkspace();
  const viewKey = Object.prototype.hasOwnProperty.call(VIEWS, searchParams.view ?? 'human') ? (searchParams.view ?? 'human') : 'human';
  const view = VIEWS[viewKey as keyof typeof VIEWS];

  const [conversations, counts, mineCount, account] = await Promise.all([
    db.conversation.findMany({
      where: viewKey === 'mine' ? { accountId, assignedToId: userId, status: { not: 'CLOSED' } } : { accountId, ...view.where },
      include: { agent: { select: { name: true } }, assignedTo: { select: { id: true, name: true, email: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    }),
    db.conversation.groupBy({ by: ['status'], where: { accountId }, _count: { _all: true } }),
    db.conversation.count({ where: { accountId, assignedToId: userId, status: { not: 'CLOSED' } } }),
    db.account.findUnique({ where: { id: accountId }, select: { handoverSlaMinutes: true } }),
  ]);
  const count = (s?: string) => (s ? counts.find((c) => c.status === s)?._count._all ?? 0 : counts.reduce((n, c) => n + c._count._all, 0));
  const statusOf: Record<string, string | undefined> = { human: 'HUMAN', ai: 'AI', closed: 'CLOSED', all: undefined };
  const tabCount = (key: string) => (key === 'mine' ? mineCount : count(statusOf[key]));

  return (
    <div>
      <div data-rise className="mb-6">
        <h1 className="page-title">Conversations</h1>
        <p className="page-lead">
          Review WhatsApp, web chat and email conversations, and open one to handle a handover.
        </p>
      </div>

      <div data-rise className="mb-4 flex flex-wrap gap-2">
        {Object.entries(VIEWS).map(([key, v]) => (
          <TabLink key={key} href={`/dashboard/conversations?view=${key}`} active={key === viewKey} icon={VIEW_ICONS[key as keyof typeof VIEWS]} count={tabCount(key)}>
            {v.label}
          </TabLink>
        ))}
      </div>

      <div data-rise data-tour="conversations">
        <InteractionDesk key={viewKey} kind="Conversations" records={conversations.map((conversation) => ({
          id: conversation.id,
          customer: contactLabel(conversation.channel, conversation.externalContactId),
          date: timeAgo(conversation.updatedAt),
          at: conversation.updatedAt.toISOString(),
          channel: channelLabel(conversation.channel) as Interaction['channel'],
          status: { AI: 'With agent', HUMAN: 'Needs a person', CLOSED: 'Closed' }[conversation.status],
          agent: conversation.agent.name,
          reason: conversation.handoffReason,
          href: `/dashboard/conversations/${conversation.id}`,
          assignee: conversation.assignedTo ? (conversation.assignedTo.id === userId ? 'You' : conversation.assignedTo.name ?? conversation.assignedTo.email) : null,
          waitingSince: waitingSince(conversation.status, conversation.turns),
          slaMinutes: account?.handoverSlaMinutes ?? 15,
          turns: ((conversation.turns as unknown as ChatTurn[]) ?? []).map((turn) => ({
            text: turn.text, speaker: turn.role === 'user' ? 'Customer' : turn.role === 'staff' ? 'Team' : 'Agent',
          })),
        }))} />
      </div>
    </div>
  );
}

/** When the customer's unanswered message arrived, if the thread is with a person and they're waiting. */
function waitingSince(status: string, raw: unknown) {
  if (status !== 'HUMAN') return null;
  const turns = (raw as ChatTurn[]) ?? [];
  const last = turns[turns.length - 1];
  return last && last.role === 'user' && last.t ? new Date(last.t).toISOString() : null;
}
