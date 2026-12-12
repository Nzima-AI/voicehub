import { db } from '@/lib/db';

export async function loadWidgetVoice(token: string) {
  const agent = await db.agent.findUnique({
    where: { widgetToken: token },
    select: {
      id: true, accountId: true, name: true, channels: true, isActive: true,
      systemPrompt: true, firstMessage: true, llmProvider: true, llmModel: true, ttsVoiceId: true,
      knowledgeBase: { select: { rawContext: true } },
    },
  });
  if (!agent?.isActive || !agent.channels.includes('WEBCHAT')) return null;

  const enabled = await db.connection.findUnique({
    where: { accountId_kind: { accountId: agent.accountId, kind: widgetVoiceKind(agent.id) } },
    select: { id: true },
  });
  return enabled ? agent : null;
}

export function widgetVoiceKind(agentId: string) {
  return `widget_voice_${agentId}`;
}
