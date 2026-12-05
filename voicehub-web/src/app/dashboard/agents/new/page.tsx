import Link from 'next/link';
import TabLink from '@/components/TabLink';
import { Headset, Megaphone, File } from '@phosphor-icons/react/dist/ssr';
import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import AgentForm from '@/components/AgentForm';
import { logActivity } from '@/lib/activity';
import { LLM_PROVIDERS, isLlmProvider } from '@/lib/llmProviders';
import { AGENT_TEMPLATES } from '@/lib/agentTemplates';

const TEMPLATE_ICONS: Record<string, typeof Headset> = { customer_service: Headset, sales_outbound: Megaphone, blank: File };

export default async function NewAgentPage({ searchParams }: { searchParams: { template?: string } }) {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;

  if (!hasRole(role, 'AGENT_MANAGER')) {
    return <p className="text-red-600">You don't have permission to create agents on this account.</p>;
  }

  const templateKey = searchParams.template && AGENT_TEMPLATES[searchParams.template] ? searchParams.template : 'blank';
  const template = AGENT_TEMPLATES[templateKey];

  const knowledgeBases = await db.knowledgeBase.findMany({
    where: { accountId },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  });

  async function createAgent(formData: FormData) {
    'use server';

    const triggerPhrases = String(formData.get('escalationTriggerPhrases') ?? '')
      .split(',').map((s) => s.trim()).filter(Boolean);
    const channels = formData.getAll('channels').map(String) as ('VOICE' | 'WHATSAPP' | 'WEBCHAT')[];
    const knowledgeBaseId = String(formData.get('knowledgeBaseId') ?? '') || null;

    await db.agent.create({
      data: {
        accountId,
        name: String(formData.get('name')),
        systemPrompt: String(formData.get('systemPrompt')),
        firstMessage: String(formData.get('firstMessage') ?? '') || null,
        ttsVoiceId: String(formData.get('ttsVoiceId') ?? '') || null,
        ...readLlmFields(formData),
        channels: channels.length ? channels : ['VOICE'],
        knowledgeBaseId,
        businessHoursEnabled: formData.get('businessHoursEnabled') === 'on',
        businessHoursStart: String(formData.get('businessHoursStart') ?? '08:00'),
        businessHoursEnd: String(formData.get('businessHoursEnd') ?? '17:00'),
        afterHoursMessage: String(formData.get('afterHoursMessage') ?? '') || null,
        tools: template.defaultTools as any, // pre-populated from the template; editable under Tools afterward
        escalation: {
          sip_uri: String(formData.get('escalationSipUri') ?? ''),
          trigger_phrases: triggerPhrases,
        },
      },
    });

    await logActivity(accountId, session?.user?.email ?? null, 'agent_created', { agentName: String(formData.get('name')) });
    redirect('/dashboard/agents');
  }

  return (
    <div>
      <h1 className="page-title mb-2">New agent</h1>

      <div className="flex flex-wrap gap-2 mb-6">
        {Object.values(AGENT_TEMPLATES).map((t) => (
          <TabLink key={t.key} href={`/dashboard/agents/new?template=${t.key}`} active={templateKey === t.key} icon={TEMPLATE_ICONS[t.key] ?? File}>
            {t.label}
          </TabLink>
        ))}
      </div>

      {templateKey !== 'blank' && (
        <p className="text-xs text-ink-muted mb-4">
          Starting from the "{template.label}" template — system prompt, greeting, and
          {templateKey === 'customer_service' ? ' business hours + a create_ticket tool' : ' create_lead/mark_do_not_contact tools'}{' '}
          are pre-filled below. Everything is editable, including after you save.
        </p>
      )}

      <AgentForm
        action={createAgent}
        knowledgeBases={knowledgeBases}
        initialValues={{
          systemPrompt: template.systemPrompt,
          firstMessage: template.firstMessage,
          businessHoursEnabled: template.businessHoursEnabled,
          afterHoursMessage: template.afterHoursMessage,
        }}
      />
    </div>
  );
}

/** Provider must be one we know how to call; a blank model means the provider's default. */
function readLlmFields(formData: FormData) {
  const provider = String(formData.get('llmProvider') ?? 'groq');
  const llmProvider = isLlmProvider(provider) ? provider : 'groq';
  const llmModel = String(formData.get('llmModel') ?? '').trim() || LLM_PROVIDERS[llmProvider].defaultModel;
  return { llmProvider, llmModel };
}
