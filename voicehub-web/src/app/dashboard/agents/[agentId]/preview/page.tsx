import { getServerSession } from 'next-auth';
import { notFound } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { getRoleForAccount, hasRole } from '@/lib/rbac';
import VoicePreview from '@/components/VoicePreview';
import { CRM_OPTIONS, CRM_PROVIDERS } from '@/lib/crmOptions';

export default async function AgentPreviewPage({ params }: { params: { agentId: string } }) {
  const session = await getServerSession(authOptions);
  const accountId = session?.activeAccountId;
  if (!accountId || !hasRole(getRoleForAccount(session.accounts, accountId), 'AGENT_MANAGER')) notFound();

  const agent = await db.agent.findFirst({
    where: { id: params.agentId, accountId, isActive: true },
    select: { id: true, name: true },
  });
  if (!agent) notFound();
  const connections = hasRole(getRoleForAccount(session.accounts, accountId), 'ADMIN')
    ? await db.connection.findMany({ where: { accountId, kind: { in: CRM_PROVIDERS.map((provider) => `crm_${provider}`) } }, select: { kind: true } })
    : [];
  const crmOptions = CRM_PROVIDERS.filter((provider) => connections.some((connection) => connection.kind === `crm_${provider}`))
    .map((provider) => ({ id: provider, label: CRM_OPTIONS[provider].label }));

  return (
    <div className="max-w-3xl">
      <a className="text-sm text-teal-700" href={`/dashboard/agents/${agent.id}`}>← Edit agent</a>
      <h1 className="page-title mt-3 mb-2">Voice preview</h1>
      <p className="text-sm text-ink-muted mb-5">{agent.name}</p>
      <VoicePreview agentId={agent.id} crmOptions={crmOptions} />
    </div>
  );
}
