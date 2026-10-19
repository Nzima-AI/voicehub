import { notFound, redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import AgentForm from '@/components/AgentForm';

export default async function EditAgentPage({ params }: { params: { agentId: string } }) {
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

    const triggerPhrases = String(formData.get('escalationTriggerPhrases') ?? '')
      .split(',').map((s) => s.trim()).filter(Boolean);
    const channels = formData.getAll('channels').map(String) as ('VOICE' | 'WHATSAPP' | 'WEBCHAT')[];
    const knowledgeBaseId = String(formData.get('knowledgeBaseId') ?? '') || null;

    await db.agent.update({
      where: { id: params.agentId },
      data: {
        name: String(formData.get('name')),
        systemPrompt: String(formData.get('systemPrompt')),
        firstMessage: String(formData.get('firstMessage') ?? '') || null,
        ttsVoiceId: String(formData.get('ttsVoiceId') ?? '') || null,
        channels: channels.length ? channels : ['VOICE'],
        knowledgeBaseId,
        businessHoursEnabled: formData.get('businessHoursEnabled') === 'on',
        businessHoursStart: String(formData.get('businessHoursStart') ?? '08:00'),
        businessHoursEnd: String(formData.get('businessHoursEnd') ?? '17:00'),
        afterHoursMessage: String(formData.get('afterHoursMessage') ?? '') || null,
        escalation: {
          sip_uri: String(formData.get('escalationSipUri') ?? ''),
          trigger_phrases: triggerPhrases,
        },
      },
    });

    redirect('/dashboard/agents');
  }

  const escalation = (agent.escalation as any) ?? {};

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-teal-900">Edit agent</h1>
        <div className="flex gap-4 text-sm">
          <a href={`/dashboard/agents/${agent.id}/tools`} className="text-teal-700 font-medium">Manage tools →</a>
          <a href={`/dashboard/agents/${agent.id}/widget`} className="text-teal-700 font-medium">Web widget →</a>
          <a href="/dashboard/knowledge-bases" className="text-teal-700 font-medium">Knowledge bases →</a>
        </div>
      </div>
      <AgentForm
        action={updateAgent}
        knowledgeBases={knowledgeBases}
        initialValues={{
          id: agent.id,
          name: agent.name,
          systemPrompt: agent.systemPrompt,
          firstMessage: agent.firstMessage ?? '',
          ttsVoiceId: agent.ttsVoiceId ?? '',
          escalationSipUri: escalation.sip_uri ?? '',
          escalationTriggerPhrases: (escalation.trigger_phrases ?? []).join(', '),
          channels: agent.channels,
          knowledgeBaseId: agent.knowledgeBaseId ?? '',
          businessHoursEnabled: agent.businessHoursEnabled,
          businessHoursStart: agent.businessHoursStart,
          businessHoursEnd: agent.businessHoursEnd,
          afterHoursMessage: agent.afterHoursMessage ?? '',
        }}
      />
    </div>
  );
}
