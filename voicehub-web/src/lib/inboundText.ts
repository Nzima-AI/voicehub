import { Agent, Conversation, KnowledgeBase } from '@prisma/client';
import { db } from './db';
import { generateChatReply, ChatTurn, trimTurns } from './textChatEngine';
import { HANDOFF_REPLY, handOffConversation, matchesTriggerPhrase } from './handoff';
import { afterHoursHandoffReply, isOpenNow } from './businessHours';

/**
 * One inbound customer message on a text channel (WhatsApp or webchat),
 * shared by both webhooks so handover behaves the same on each:
 *  - with a person (HUMAN): store the message, no AI reply — staff answer
 *    from /dashboard/conversations
 *  - CLOSED: a new message reopens the thread with the AI
 *  - a keyword auto-reply answers at once, without the model
 *  - an escalation trigger phrase hands over before the model runs
 *  - otherwise the AI replies, and may hand over itself via handoff_to_human
 *
 * Returns the reply to send back, or null when a person owns the thread.
 */
export async function handleInboundText(
  agent: Agent & { knowledgeBase: KnowledgeBase | null },
  conversation: Conversation,
  userText: string
): Promise<{ reply: string | null; handedOff: boolean }> {
  const history = (conversation.turns as unknown as ChatTurn[]) ?? [];
  const userTurn: ChatTurn = { role: 'user', text: userText, t: Date.now() };

  if (conversation.status === 'HUMAN') {
    await saveTurns(conversation.id, [...history, userTurn]);
    return { reply: null, handedOff: true };
  }
  if (conversation.status === 'CLOSED') {
    await db.conversation.update({ where: { id: conversation.id }, data: { status: 'AI' } });
  }

  // A keyword auto-reply ("HOURS", "PRICE") answers at once, without the model.
  const keyword = userText.trim().replace(/[^\p{L}\p{N} ]/gu, '').toUpperCase();
  if (keyword && keyword.length <= 32) {
    const match = await db.keywordReply.findUnique({ where: { agentId_keyword: { agentId: agent.id, keyword } } });
    if (match) {
      await db.keywordReply.update({ where: { id: match.id }, data: { hits: { increment: 1 } } });
      await saveTurns(conversation.id, [...history, userTurn, { role: 'assistant', text: match.reply, t: Date.now() }]);
      return { reply: match.reply, handedOff: false };
    }
  }

  if (matchesTriggerPhrase(agent.escalation, userText)) {
    await handOffConversation({ conversationId: conversation.id, accountId: conversation.accountId, reason: userText });
    const reply = await handoffReply(agent, conversation.accountId);
    await saveTurns(conversation.id, [...history, userTurn, { role: 'assistant', text: reply, t: Date.now() }]);
    return { reply, handedOff: true };
  }

  let replyText: string;
  try {
    replyText = await generateChatReply(
      {
        id: agent.id,
        accountId: conversation.accountId,
        systemPrompt: agent.systemPrompt,
        llmProvider: agent.llmProvider,
        llmModel: agent.llmModel,
        tools: agent.tools,
        knowledgeBaseId: agent.knowledgeBaseId,
        knowledgeBaseContext: agent.knowledgeBase?.rawContext ?? '',
        language: agent.language,
        matchCustomerLanguage: agent.matchCustomerLanguage,
      },
      history,
      userText,
      conversation.id
    );
  } catch (err) {
    // No AI key yet, or the provider is down: a person picks the thread up
    // from Needs a person rather than the customer seeing an error.
    console.error('[inbound-text] AI reply failed, handing to a person:', err);
    await handOffConversation({ conversationId: conversation.id, accountId: conversation.accountId, reason: 'The AI could not reply; a person needs to answer.' });
    const reply = await handoffReply(agent, conversation.accountId);
    await saveTurns(conversation.id, [...history, userTurn, { role: 'assistant', text: reply, t: Date.now() }]);
    return { reply, handedOff: true };
  }

  await saveTurns(conversation.id, [...history, userTurn, { role: 'assistant', text: replyText, t: Date.now() }]);

  // handoff_to_human may have run during generation.
  const after = await db.conversation.findUnique({ where: { id: conversation.id }, select: { status: true } });
  return { reply: replyText, handedOff: after?.status === 'HUMAN' };
}

async function saveTurns(conversationId: string, turns: ChatTurn[]) {
  await db.conversation.update({ where: { id: conversationId }, data: { turns: trimTurns(turns) as any } });
}

/** The handover message: "a team member will reply here", or when the business is closed, when they're back. */
async function handoffReply(agent: Agent, accountId: string) {
  if (!agent.businessHoursEnabled) return HANDOFF_REPLY;
  const account = await db.account.findUnique({ where: { id: accountId }, select: { holidays: true } });
  const holidays = account?.holidays ?? [];
  return isOpenNow(agent, holidays) ? HANDOFF_REPLY : afterHoursHandoffReply(agent, holidays);
}
