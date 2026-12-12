import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { widgetVoiceKind } from '@/lib/widgetVoice';
import { revalidatePath } from 'next/cache';
import WidgetInstall from './WidgetInstall';

async function requireManager(accountId: string) {
  const current = await getWorkspace();
  if (current.accountId !== accountId || !current.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
}

export default async function AgentWidgetPage({ params }: { params: { agentId: string } }) {
  const workspace = await getWorkspace();
  const { accountId } = workspace;
  const canManage = workspace.can('AGENT_MANAGER');

  const agent = await db.agent.findFirst({ where: { id: params.agentId, accountId } });
  if (!agent) notFound();

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://your-app.vercel.app';
  const webchatEnabled = agent.channels.includes('WEBCHAT');

  const kind = widgetVoiceKind(agent.id);
  const voiceEnabled = Boolean(await db.connection.findUnique({
    where: { accountId_kind: { accountId, kind } },
    select: { id: true },
  }));

  async function setVoice(formData: FormData) {
    'use server';
    await requireManager(accountId);

    const current = await db.agent.findFirst({ where: { id: params.agentId, accountId }, select: { channels: true } });
    if (!current) return;

    if (formData.get('enable') === 'true' && current.channels.includes('WEBCHAT')) {
      await db.connection.upsert({
        where: { accountId_kind: { accountId, kind } },
        create: { accountId, kind, label: 'Website voice', secret: '' },
        update: {},
      });
    } else {
      await db.connection.deleteMany({ where: { accountId, kind } });
    }
    revalidatePath(`/dashboard/agents/${params.agentId}/widget`);
  }

  async function toggleWebchat() {
    'use server';
    await requireManager(accountId);

    const current = await db.agent.findFirst({ where: { id: params.agentId, accountId } });
    if (!current) return;

    const enabled = current.channels.includes('WEBCHAT');
    const nextChannels = enabled
      ? current.channels.filter((c) => c !== 'WEBCHAT')
      : [...current.channels, 'WEBCHAT' as const];

    await db.agent.update({ where: { id: params.agentId, accountId }, data: { channels: nextChannels } });
    revalidatePath(`/dashboard/agents/${params.agentId}/widget`);
  }

  async function regenerateToken() {
    'use server';
    await requireManager(accountId);

    await db.agent.update({
      where: { id: params.agentId, accountId },
      data: { widgetToken: crypto.randomUUID() },
    });
    revalidatePath(`/dashboard/agents/${params.agentId}/widget`);
  }

  return (
    <div>
      <h1 className="page-title mb-1">Web widget — {agent.name}</h1>
      <p className="text-sm text-ink-muted mb-6">
        Paste this snippet into any website's HTML (just before <code className="rounded bg-white px-1 font-mono text-[13px]">&lt;/body&gt;</code>)
        to add a chat bubble powered by this agent.
      </p>

      <div className="panel p-5 mb-6">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium text-ink-soft">Web chat channel</span>
          {canManage ? (
            <form action={toggleWebchat}>
              <button
                type="submit"
                className={`text-xs px-3 py-1 rounded-full font-medium ${webchatEnabled ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-ink-muted'}`}
              >
                {webchatEnabled ? 'Enabled — click to disable' : 'Disabled — click to enable'}
              </button>
            </form>
          ) : (
            <span className="text-xs text-ink-muted">{webchatEnabled ? 'Enabled' : 'Disabled'}</span>
          )}
        </div>

        {!webchatEnabled && (
          <p className="text-xs text-orange-600 mb-3">
            Enable the web chat channel above before embedding — the widget will show an error until you do.
          </p>
        )}

        <WidgetInstall appUrl={appUrl} token={agent.widgetToken} enabled={webchatEnabled} />
      </div>

      <div className="panel mb-6 space-y-3 p-5">
        <h2 className="panel-title">Website voice</h2>
        <p className="text-sm text-ink-muted">Add a Talk to us link to the chat widget. It opens a voice session in a new tab where visitors can grant microphone access.</p>
        <p className="text-sm text-ink-muted">Voice uses this agent’s company knowledge. Visitors can return to chat for bookings, CRM requests and staff handoff.</p>
        {canManage && <form action={setVoice}>
          <input type="hidden" name="enable" value={String(!voiceEnabled)} />
          <button type="submit" className="btn-ghost" disabled={!webchatEnabled && !voiceEnabled}>
            {voiceEnabled ? 'Disable website voice' : 'Enable website voice'}
          </button>
        </form>}
        {voiceEnabled && webchatEnabled && <a className="btn-ghost" href={`/widget/voice?token=${encodeURIComponent(agent.widgetToken)}`} target="_blank" rel="noopener noreferrer">Test public voice</a>}
      </div>

      <section className="panel mb-6 space-y-3 p-5">
        <h2 className="panel-title">Set up customer support</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li><a className="underline" href="/dashboard/knowledge-bases">Import company FAQs and product pages</a> and attach the knowledge base in the agent editor.</li>
          <li><a className="underline" href={`/dashboard/agents/${agent.id}/tools`}>Enable lead capture, booking or handoff</a> for this agent.</li>
          <li><a className="underline" href="/dashboard/settings/developers">Connect a lead-created webhook</a> to send new leads to your CRM.</li>
          <li>Test a real question and request a person. Check the transcript and send a staff reply from <a className="underline" href="/dashboard/conversations">Conversations</a>.</li>
        </ol>
      </section>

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
