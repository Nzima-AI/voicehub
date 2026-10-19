import Link from 'next/link';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';

export default async function AgentsListPage() {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;

  const agents = await db.agent.findMany({
    where: { accountId },
    include: { phoneNumbers: true },
    orderBy: { createdAt: 'desc' },
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-teal-900">Agents</h1>
        <Link href="/dashboard/agents/new" className="bg-orange-500 text-white rounded-md px-4 py-2 text-sm font-medium">
          + New agent
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {agents.map((agent) => (
          <div
            key={agent.id}
            className="block bg-white border border-slate-200 rounded-lg p-5"
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-teal-900">{agent.name}</h3>
              <span className={`text-xs px-2 py-1 rounded-full ${agent.isActive ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                {agent.isActive ? 'Active' : 'Disabled'}
              </span>
            </div>
            <p className="text-sm text-slate-500 line-clamp-2">{agent.systemPrompt}</p>
            <p className="text-xs text-slate-400 mt-3 mb-3">
              {agent.phoneNumbers.length} number{agent.phoneNumbers.length === 1 ? '' : 's'} attached
            </p>
            <div className="flex gap-4 text-sm">
              <Link href={`/dashboard/agents/${agent.id}`} className="text-teal-700 font-medium">Edit</Link>
              <Link href={`/dashboard/agents/${agent.id}/tools`} className="text-teal-700 font-medium">Tools</Link>
              <Link href={`/dashboard/agents/${agent.id}/widget`} className="text-teal-700 font-medium">Widget</Link>
            </div>
          </div>
        ))}
        {agents.length === 0 && (
          <p className="text-slate-400 text-sm">No agents yet — create your first one to get started.</p>
        )}
      </div>
    </div>
  );
}
