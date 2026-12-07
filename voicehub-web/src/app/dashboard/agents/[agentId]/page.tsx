import { notFound, redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import AgentForm from '@/components/AgentForm';
import { logActivity } from '@/lib/activity';
import { agentDataFromForm, snapshotAgent } from '@/lib/agentForm';

export default async function EditAgentPage({ params, searchParams }: { params: { agentId: string }; searchParams: { notice?: string } }) {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;

  const agent = await db.agent.findFirst({ where: { id: params.agentId, accountId } });
  if (!agent) notFound();

  const knowledgeBases = await db.knowledgeBase.findMany({
    where: { accountId },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  });

  async function updateAgent(formData: FormData) {
    'use server';
    if (!hasRole(role, 'AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    const { data, whatsappRemoved } = await agentDataFromForm(formData, accountId);
    await db.agent.update({ where: { id: params.agentId }, data });
    await snapshotAgent(params.agentId, session?.user?.email ?? null);
    await logActivity(accountId, session?.user?.email ?? null, 'agent_updated', { agentName: data.name });
    redirect(whatsappRemoved ? `/dashboard/agents/${params.agentId}?notice=whatsapp` : '/dashboard/agents');
  }

  const escalation = (agent.escalation as any) ?? {};

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="page-title">Edit agent</h1>
        <div className="flex flex-wrap gap-4 text-sm">
          {agent.isActive && hasRole(role, 'AGENT_MANAGER') && (
            <a href={`/dashboard/agents/${agent.id}/preview`} className="text-teal-700 font-medium">Test with microphone →</a>
          )}
          <a href={`/dashboard/agents/${agent.id}/quality`} className="text-teal-700 font-medium">Quality and history →</a>
          <a href={`/dashboard/agents/${agent.id}/tools`} className="text-teal-700 font-medium">Manage tools →</a>
          <a href={`/dashboard/agents/${agent.id}/keywords`} className="text-teal-700 font-medium">Keyword replies →</a>
          <a href={`/dashboard/agents/${agent.id}/widget`} className="text-teal-700 font-medium">Web widget →</a>
          <a href="/dashboard/knowledge-bases" className="text-teal-700 font-medium">Knowledge bases →</a>
        </div>
      </div>
      {searchParams.notice === 'whatsapp' && <p role="alert" className="vh-plan-notice">Saved without WhatsApp: your plan doesn’t include it. <a href="/dashboard/billing">Upgrade under Billing</a> to turn it on.</p>}
      <AgentForm
        action={updateAgent}
        knowledgeBases={knowledgeBases}
        initialValues={{
          id: agent.id,
          name: agent.name,
          systemPrompt: agent.systemPrompt,
          firstMessage: agent.firstMessage ?? '',
          llmProvider: agent.llmProvider,
          llmModel: agent.llmModel,
          ttsVoiceId: agent.ttsVoiceId ?? '',
          escalationSipUri: escalation.sip_uri ?? '',
          escalationTriggerPhrases: (escalation.trigger_phrases ?? []).join(', '),
          channels: agent.channels,
          knowledgeBaseId: agent.knowledgeBaseId ?? '',
          businessHoursEnabled: agent.businessHoursEnabled,
          businessHoursStart: agent.businessHoursStart,
          businessHoursEnd: agent.businessHoursEnd,
          businessDays: agent.businessDays,
          recordCalls: agent.recordCalls,
          language: agent.language,
          matchCustomerLanguage: agent.matchCustomerLanguage,
          afterHoursMessage: agent.afterHoursMessage ?? '',
        }}
      />
    </div>
  );
}

