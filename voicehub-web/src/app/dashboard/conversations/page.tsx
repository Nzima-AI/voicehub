import Link from 'next/link';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { ChatTurn } from '@/lib/textChatEngine';
import { ConversationStatusBadge, contactLabel, ChannelDot, timeAgo } from '@/components/ConversationStatusBadge';

const VIEWS = {
  human: { label: 'Needs a person', where: { status: 'HUMAN' as const } },
  ai: { label: 'With the AI', where: { status: 'AI' as const } },
  closed: { label: 'Closed', where: { status: 'CLOSED' as const } },
  all: { label: 'All', where: {} },
};

export default async function ConversationsPage({ searchParams }: { searchParams: { view?: string } }) {
  const { accountId } = await getWorkspace();
  const viewKey = (searchParams.view ?? 'human') in VIEWS ? (searchParams.view ?? 'human') : 'human';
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
          WhatsApp and web chat threads. An agent hands a thread to a person when the customer uses a trigger phrase or
          the agent calls <code className="rounded bg-white px-1 font-mono text-[13px]">handoff_to_human</code>. The AI stays quiet until you hand it back.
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

      <ul data-rise data-tour="conversations" className="panel divide-y divide-line">
        {conversations.map((c) => {
          const turns = (c.turns as unknown as ChatTurn[]) ?? [];
          const last = turns[turns.length - 1];
          return (
            <li key={c.id}>
              <Link href={`/dashboard/conversations/${c.id}`} className="flex items-start gap-3 px-5 py-4 transition-colors hover:bg-canvas/60">
                <ChannelDot channel={c.channel} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-medium">{contactLabel(c.channel, c.externalContactId)}</span>
                    <span className="shrink-0 text-xs text-ink-muted">{timeAgo(c.updatedAt)}</span>
                  </div>
                  <div className="mt-0.5 truncate text-sm text-ink-soft">
                    {last ? `${last.role === 'user' ? '' : last.role === 'staff' ? 'You: ' : 'Agent: '}${last.text}` : 'No messages yet'}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-ink-muted">
                    <ConversationStatusBadge status={c.status} />
                    <span>{c.agent.name}</span>
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
        {conversations.length === 0 && <li className="px-5 py-10 text-center text-sm text-ink-muted">No conversations here.</li>}
      </ul>
    </div>
  );
}
