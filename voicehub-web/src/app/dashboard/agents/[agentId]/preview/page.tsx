import { getServerSession } from 'next-auth';
import { notFound } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { getRoleForAccount, hasRole } from '@/lib/rbac';
import VoicePreview from '@/components/VoicePreview';

export default async function AgentPreviewPage({ params }: { params: { agentId: string } }) {
  const session = await getServerSession(authOptions);
  const accountId = session?.activeAccountId;
  if (!accountId || !hasRole(getRoleForAccount(session.accounts, accountId), 'AGENT_MANAGER')) notFound();

  const agent = await db.agent.findFirst({
    where: { id: params.agentId, accountId, isActive: true },
    select: { id: true, name: true },
  });
  if (!agent) notFound();

  return (
    <div className="max-w-3xl">
      <a className="text-sm text-teal-700" href={`/dashboard/agents/${agent.id}`}>← Edit agent</a>
      <h1 className="page-title mt-3 mb-2">Voice preview</h1>
      <p className="text-sm text-ink-muted mb-5">{agent.name}</p>
      <VoicePreview agentId={agent.id} />
    </div>
  );
}
