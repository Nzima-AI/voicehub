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
import { agentDataFromForm, snapshotAgent } from '@/lib/agentForm';
import { overLimit } from '@/lib/plan';

const TEMPLATE_ICONS: Record<string, typeof Headset> = { customer_service: Headset, sales_outbound: Megaphone, blank: File };

export default async function NewAgentPage({ searchParams }: { searchParams: { template?: string; limit?: string } }) {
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
    const limit = await overLimit(accountId, 'agents');
    if (limit) redirect(`/dashboard/agents/new?template=${templateKey}&limit=1`);
    const { data, whatsappRemoved } = await agentDataFromForm(formData, accountId);
    const agent = await db.agent.create({
      data: { accountId, ...data, tools: template.defaultTools as any }, // tools editable under Tools afterwards
    });
    await snapshotAgent(agent.id, session?.user?.email ?? null);
    await logActivity(accountId, session?.user?.email ?? null, 'agent_created', { agentName: data.name });
    redirect(whatsappRemoved ? `/dashboard/agents/${agent.id}?notice=whatsapp` : '/dashboard/agents');
  }

  const limitMessage = searchParams.limit ? await overLimit(accountId, 'agents') : null;

  return (
    <div>
      <h1 className="page-title mb-2">New agent</h1>
      {limitMessage && <p role="alert" className="vh-plan-notice">{limitMessage} <a href="/dashboard/billing">Billing</a></p>}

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
