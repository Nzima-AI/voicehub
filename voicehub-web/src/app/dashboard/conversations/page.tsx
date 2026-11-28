import Link from 'next/link';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { ChatTurn } from '@/lib/textChatEngine';
import { ConversationStatusBadge, contactLabel } from '@/components/ConversationStatusBadge';

const VIEWS = {
  human: { label: 'Needs a person', where: { status: 'HUMAN' as const } },
  ai: { label: 'With the AI', where: { status: 'AI' as const } },
  closed: { label: 'Closed', where: { status: 'CLOSED' as const } },
  all: { label: 'All', where: {} },
};

export default async function ConversationsPage({ searchParams }: { searchParams: { view?: string } }) {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;
  const viewKey = (searchParams.view ?? 'human') in VIEWS ? (searchParams.view ?? 'human') : 'human';
  const view = VIEWS[viewKey as keyof typeof VIEWS];

  const [conversations, humanCount] = await Promise.all([
    db.conversation.findMany({
      where: { accountId, ...view.where },
      include: { agent: { select: { name: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    }),
    db.conversation.count({ where: { accountId, status: 'HUMAN' } }),
  ]);

  return (
    <div>
      <h1 className="text-2xl font-bold text-teal-900 mb-2">Conversations</h1>
      <p className="text-sm text-slate-500 mb-6">
        WhatsApp and web chat threads. An agent hands a thread to a person when the customer uses an escalation
        trigger phrase or the agent calls <code className="bg-slate-100 px-1 rounded">handoff_to_human</code>.
        The AI stays quiet until you hand it back.
      </p>

      <div className="flex gap-2 mb-4">
        {Object.entries(VIEWS).map(([key, v]) => (
          <Link
            key={key}
            href={`/dashboard/conversations?view=${key}`}
            className={`text-sm px-3 py-1.5 rounded-full border ${
              key === viewKey ? 'bg-teal-900 text-white border-teal-900' : 'border-slate-300 text-slate-600'
            }`}
          >
            {v.label}{key === 'human' && humanCount > 0 ? ` (${humanCount})` : ''}
          </Link>
        ))}
      </div>

      <table className="w-full text-sm bg-white rounded-lg overflow-hidden border border-slate-200">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-3">Contact</th>
            <th className="p-3">Last message</th>
            <th className="p-3">Agent</th>
            <th className="p-3">Status</th>
            <th className="p-3">Updated</th>
          </tr>
        </thead>
        <tbody>
          {conversations.map((c) => {
            const turns = (c.turns as unknown as ChatTurn[]) ?? [];
            const last = turns[turns.length - 1];
            return (
              <tr key={c.id} className="border-t border-slate-100">
                <td className="p-3">
                  <Link href={`/dashboard/conversations/${c.id}`} className="font-medium text-teal-900 hover:underline">
                    {contactLabel(c.channel, c.externalContactId)}
                  </Link>
                  <div className="text-xs text-slate-400">{c.channel === 'WHATSAPP' ? 'WhatsApp' : 'Web chat'}</div>
                </td>
                <td className="p-3 text-slate-500 max-w-md truncate">{last?.text ?? '—'}</td>
                <td className="p-3 text-slate-500">{c.agent.name}</td>
                <td className="p-3"><ConversationStatusBadge status={c.status} /></td>
                <td className="p-3 text-slate-400 text-xs">{c.updatedAt.toLocaleString('en-ZA')}</td>
              </tr>
            );
          })}
          {conversations.length === 0 && (
            <tr><td colSpan={5} className="p-3 text-slate-400">No conversations here.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
