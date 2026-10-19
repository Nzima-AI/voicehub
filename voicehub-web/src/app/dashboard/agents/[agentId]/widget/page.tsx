import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import { revalidatePath } from 'next/cache';

export default async function AgentWidgetPage({ params }: { params: { agentId: string } }) {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;
  const canManage = hasRole(role, 'AGENT_MANAGER');

  const agent = await db.agent.findFirst({ where: { id: params.agentId, accountId } });
  if (!agent) notFound();

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://your-app.vercel.app';
  const webchatEnabled = agent.channels.includes('WEBCHAT');

  const snippet = `<script
  src="${appUrl}/widget.js"
  data-agent-token="${agent.widgetToken}"
  data-api-base="${appUrl}"
  data-color="#0b3b3c"
></script>`;

  async function toggleWebchat(formData: FormData) {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');

    const current = await db.agent.findFirst({ where: { id: params.agentId, accountId } });
    if (!current) return;

    const enabled = current.channels.includes('WEBCHAT');
    const nextChannels = enabled
      ? current.channels.filter((c) => c !== 'WEBCHAT')
      : [...current.channels, 'WEBCHAT' as const];

    await db.agent.update({ where: { id: params.agentId }, data: { channels: nextChannels } });
    revalidatePath(`/dashboard/agents/${params.agentId}/widget`);
  }

  async function regenerateToken() {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');

    await db.agent.update({
      where: { id: params.agentId },
      data: { widgetToken: crypto.randomUUID() },
    });
    revalidatePath(`/dashboard/agents/${params.agentId}/widget`);
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-teal-900 mb-1">Web widget — {agent.name}</h1>
      <p className="text-sm text-slate-500 mb-6">
        Paste this snippet into any website's HTML (just before <code className="bg-slate-100 px-1 rounded">&lt;/body&gt;</code>)
        to add a chat bubble powered by this agent.
      </p>

      <div className="bg-white border border-slate-200 rounded-lg p-5 mb-6">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium text-slate-700">Web chat channel</span>
          {canManage ? (
            <form action={toggleWebchat}>
              <button
                type="submit"
                className={`text-xs px-3 py-1 rounded-full font-medium ${webchatEnabled ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}
              >
                {webchatEnabled ? 'Enabled — click to disable' : 'Disabled — click to enable'}
              </button>
            </form>
          ) : (
            <span className="text-xs text-slate-500">{webchatEnabled ? 'Enabled' : 'Disabled'}</span>
          )}
        </div>

        {!webchatEnabled && (
          <p className="text-xs text-orange-600 mb-3">
            Enable the web chat channel above before embedding — the widget will show an error until you do.
          </p>
        )}

        <pre className="bg-slate-900 text-slate-100 text-xs p-4 rounded-md overflow-x-auto">
          {snippet}
        </pre>
      </div>

      {canManage && (
        <form action={regenerateToken}>
          <button type="submit" className="text-sm text-red-600">
            Regenerate widget token (invalidates the snippet above — update any site using it)
          </button>
        </form>
      )}
    </div>
  );
}
