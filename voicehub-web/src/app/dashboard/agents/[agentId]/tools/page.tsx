import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import { revalidatePath } from 'next/cache';
import ToolBuilder from '@/components/ToolBuilder';
import { AgentToolConfig } from '@/types/tool';

export default async function AgentToolsPage({ params }: { params: { agentId: string } }) {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;
  const canManage = hasRole(role, 'AGENT_MANAGER');

  const agent = await db.agent.findFirst({ where: { id: params.agentId, accountId } });
  if (!agent) notFound();

  const tools = ((agent.tools as unknown as AgentToolConfig[]) ?? []);

  async function addTool(formData: FormData) {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');

    const handlerType = String(formData.get('handlerType'));
    const handler =
      handlerType === 'webhook'
        ? { type: 'webhook' as const, webhookUrl: String(formData.get('webhookUrl')) }
        : handlerType === 'static'
        ? { type: 'static' as const, staticResponse: String(formData.get('staticResponse')) }
        : { type: 'builtin' as const, builtinName: String(formData.get('builtinName')) as 'create_lead' | 'mark_do_not_contact' | 'create_ticket' };

    const newTool: AgentToolConfig = {
      name: String(formData.get('name')),
      description: String(formData.get('description')),
      parameters: JSON.parse(String(formData.get('parametersJson') ?? '[]')),
      handler,
    };

    const currentAgent = await db.agent.findFirst({ where: { id: params.agentId, accountId } });
    const currentTools = ((currentAgent?.tools as unknown as AgentToolConfig[]) ?? []);

    if (currentTools.some((t) => t.name === newTool.name)) {
      throw new Error(`A tool named "${newTool.name}" already exists on this agent.`);
    }

    await db.agent.update({
      where: { id: params.agentId },
      data: { tools: [...currentTools, newTool] as any },
    });

    revalidatePath(`/dashboard/agents/${params.agentId}/tools`);
  }

  async function deleteTool(formData: FormData) {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');

    const toolName = String(formData.get('toolName'));
    const currentAgent = await db.agent.findFirst({ where: { id: params.agentId, accountId } });
    const currentTools = ((currentAgent?.tools as unknown as AgentToolConfig[]) ?? []);

    await db.agent.update({
      where: { id: params.agentId },
      data: { tools: currentTools.filter((t) => t.name !== toolName) as any },
    });

    revalidatePath(`/dashboard/agents/${params.agentId}/tools`);
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-teal-900 mb-1">Tools — {agent.name}</h1>
      <p className="text-sm text-slate-500 mb-6">
        Tools let this agent take real actions mid-call — look something up, save a lead, trigger a
        webhook into your own system. The LLM decides when to call one based on its description below.
      </p>

      {canManage && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6 text-sm">
          <p className="font-medium text-amber-900 mb-1">Verifying webhook calls</p>
          <p className="text-amber-800">
            Every webhook tool call is signed with this agent's secret in the{' '}
            <code className="bg-amber-100 px-1 rounded">X-VoiceHub-Tool-Signature</code> header
            (HMAC-SHA256 of the raw JSON body). Verify it on your end before trusting a request.
          </p>
          <code className="block mt-2 bg-slate-900 text-slate-100 text-xs p-2 rounded">
            {agent.toolWebhookSecret}
          </code>
        </div>
      )}

      <div className="space-y-3 mb-8">
        {tools.map((tool) => (
          <div key={tool.name} className="bg-white border border-slate-200 rounded-lg p-4 flex justify-between items-start">
            <div>
              <div className="font-mono text-sm font-semibold text-teal-900">{tool.name}</div>
              <p className="text-sm text-slate-500">{tool.description}</p>
              <p className="text-xs text-slate-400 mt-1">
                {tool.parameters.length} parameter{tool.parameters.length === 1 ? '' : 's'} ·{' '}
                {tool.handler.type === 'webhook' && `webhook → ${tool.handler.webhookUrl}`}
                {tool.handler.type === 'static' && 'static response'}
                {tool.handler.type === 'builtin' && `built-in (${tool.handler.builtinName})`}
              </p>
            </div>
            {canManage && (
              <form action={deleteTool}>
                <input type="hidden" name="toolName" value={tool.name} />
                <button type="submit" className="text-xs text-red-500">Remove</button>
              </form>
            )}
          </div>
        ))}
        {tools.length === 0 && <p className="text-slate-400 text-sm">No tools configured yet.</p>}
      </div>

      {canManage && (
        <>
          <h2 className="font-semibold text-teal-900 mb-3">Add a tool</h2>
          <ToolBuilder action={addTool} />
        </>
      )}
    </div>
  );
}
