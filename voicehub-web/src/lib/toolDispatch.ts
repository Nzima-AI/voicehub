import { db } from './db';
import { AgentToolConfig } from '@/types/tool';
import { sendSignedToolWebhook } from './toolWebhook';
import { retrieveRelevantChunks, selectRelevantContext } from './knowledgeBase';
import { handOffConversation } from './handoff';
import { emitEvent } from './webhooks';
import { lookupOrder } from './stores';
import { checkAvailability, bookAppointment } from './googleCalendar';

/**
 * Shared tool-execution dispatch — used by the voice runtime's tool_call
 * webhook (calls/events/route.ts) AND the text channels (WhatsApp/webchat,
 * via textChatEngine.ts), so a tenant configures a tool once and it works
 * identically no matter which channel triggered it.
 */
export async function executeAgentTool({
  agentId,
  toolName,
  args,
  accountId,
  callSid,
  conversationId,
}: {
  agentId: string;
  toolName: string;
  args: any;
  accountId: string;
  callSid?: string;
  conversationId?: string;
}) {
  if (!agentId) {
    return { success: false, error: 'No agentId provided — cannot resolve which tools are configured.' };
  }

  const agent = await db.agent.findFirst({ where: { id: agentId, accountId } });
  if (!agent) {
    return { success: false, error: `Unknown agent "${agentId}".` };
  }

  // Auto-injected whenever a knowledge base is attached (see
  // toolSchema.ts's getSearchKnowledgeBaseToolDef, appended server-side in
  // resolve/route.ts and textChatEngine.ts) — not stored in Agent.tools,
  // so it's handled here rather than looked up in configuredTools below.
  if (toolName === 'search_knowledge_base') {
    if (!agent.knowledgeBaseId) {
      return { success: false, error: 'No knowledge base attached to this agent.' };
    }
    return searchKnowledgeBase(agent.knowledgeBaseId, String(args?.query ?? ''));
  }

  if (toolName === 'report_knowledge_gap') {
    return recordKnowledgeGap(agent.accountId, agent.id, String(args?.question ?? ''));
  }

  const configuredTools = (agent.tools as unknown as AgentToolConfig[]) ?? [];
  const toolConfig = configuredTools.find((t) => t.name === toolName);

  if (!toolConfig) {
    return { success: false, error: `Unknown tool "${toolName}" — not configured on this agent.` };
  }

  switch (toolConfig.handler.type) {
    case 'builtin':
      return runBuiltinTool(toolConfig.handler.builtinName, args, { accountId, callSid, conversationId });

    case 'webhook': {
      const result = await sendSignedToolWebhook(
        toolConfig.handler.webhookUrl,
        { tool: toolName, arguments: args, account_id: accountId, call_sid: callSid },
        agent.toolWebhookSecret
      );
      if (!result.ok) return { success: false, error: result.error };
      return result.json;
    }

    case 'static': {
      try {
        return JSON.parse(toolConfig.handler.staticResponse);
      } catch {
        return { success: false, error: 'Configured static response is not valid JSON.' };
      }
    }

    default:
      return { success: false, error: 'Unrecognised tool handler type.' };
  }
}

/** The handful of tools VoiceHub itself implements, available to every tenant without a webhook. */
async function runBuiltinTool(
  builtinName: string,
  args: any,
  ctx: { accountId: string; callSid?: string; conversationId?: string }
) {
  switch (builtinName) {
    case 'lookup_order':
      return { success: true, ...(await lookupOrder(ctx.accountId, String(args?.order_number ?? ''), args?.email_or_phone)) };
    case 'check_availability':
      return checkAvailability(ctx.accountId, String(args?.date ?? '')).catch((err) => {
        console.error('[tools] check_availability failed:', err);
        return { success: false, error: 'The calendar couldn’t be reached. Offer to take details for a call back.' };
      });
    case 'book_appointment':
      return bookAppointment(ctx.accountId, args ?? {}).catch((err) => {
        console.error('[tools] book_appointment failed:', err);
        return { success: false, error: 'The booking didn’t go through. Offer to take details for a call back.' };
      });
    case 'create_lead': {
      // Only link the call if its row exists yet and isn't already linked to
      // a lead (Lead.callId is unique) — otherwise the create would throw.
      const call = ctx.callSid
        ? await db.call.findUnique({ where: { callSid: ctx.callSid }, select: { id: true, lead: { select: { id: true } } } })
        : null;
      const lead = await db.lead.create({
        data: {
          accountId: ctx.accountId,
          name: args?.name ?? null,
          phone: args?.phone ?? null,
          notes: args?.notes ?? null,
          callId: call && !call.lead ? call.id : null,
        },
      });
      await emitEvent(ctx.accountId, 'lead.created', { lead_id: lead.id, name: lead.name, phone: lead.phone, notes: lead.notes, call_sid: ctx.callSid ?? null });
      return { success: true, lead_id: lead.id };
    }
    case 'mark_do_not_contact': {
      if (!args?.phone) return { success: false, error: 'phone is required.' };
      await db.doNotContact.upsert({
        where: { accountId_phone: { accountId: ctx.accountId, phone: args.phone } },
        create: { accountId: ctx.accountId, phone: args.phone, reason: args?.reason ?? 'Requested during call' },
        update: {},
      });
      return { success: true, message: 'This number will not be called again.' };
    }
    case 'create_ticket': {
      if (!args?.subject) return { success: false, error: 'subject is required.' };
      const allowedPriorities = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];
      const requestedPriority = String(args?.priority ?? 'NORMAL').toUpperCase();
      const priority = allowedPriorities.includes(requestedPriority) ? requestedPriority : 'NORMAL';

      const ticket = await db.supportTicket.create({
        data: {
          accountId: ctx.accountId,
          callSid: ctx.callSid ?? null,
          conversationId: ctx.conversationId ?? null,
          name: args?.name ?? null,
          phone: args?.phone ?? null,
          subject: args.subject,
          description: args?.description ?? null,
          priority: priority as any,
        },
      });
      await emitEvent(ctx.accountId, 'ticket.created', { ticket_id: ticket.id, subject: ticket.subject, priority: ticket.priority, conversation_id: ticket.conversationId, call_sid: ticket.callSid });
      return { success: true, ticket_id: ticket.id };
    }
    case 'handoff_to_human': {
      const reason = String(args?.reason ?? 'Customer asked for a person');
      if (ctx.conversationId) {
        const ticket = await handOffConversation({
          conversationId: ctx.conversationId,
          accountId: ctx.accountId,
          reason,
          name: args?.name ?? null,
          phone: args?.phone ?? null,
        });
        return { success: true, ticket_id: ticket?.id, message: 'A team member will take over this conversation.' };
      }
      // Voice: the runtime sees handoff=true and runs its warm transfer once
      // the model has finished speaking (mediaStreamHandler.js).
      const ticket = await db.supportTicket.create({
        data: {
          accountId: ctx.accountId,
          callSid: ctx.callSid ?? null,
          name: args?.name ?? null,
          phone: args?.phone ?? null,
          subject: `Call handover: ${reason}`.slice(0, 200),
          description: reason,
        },
      });
      await emitEvent(ctx.accountId, 'ticket.created', { ticket_id: ticket.id, subject: ticket.subject, priority: ticket.priority, call_sid: ticket.callSid });
      return { success: true, handoff: true, ticket_id: ticket.id };
    }
    default:
      return { success: false, error: `Unknown builtin "${builtinName}".` };
  }
}

/**
 * Tries real semantic retrieval first, falls back to keyword matching over
 * the raw text if the KB isn't indexed yet or embeddings are unavailable —
 * same fallback chain used everywhere else this KB gets read.
 */
async function searchKnowledgeBase(knowledgeBaseId: string, query: string) {
  if (!query.trim()) return { success: false, error: 'query is required.' };

  try {
    const context = await retrieveRelevantChunks(knowledgeBaseId, query);
    return { success: true, result: context };
  } catch {
    const kb = await db.knowledgeBase.findUnique({ where: { id: knowledgeBaseId } });
    if (!kb?.rawContext) return { success: false, error: 'This knowledge base has no content yet.' };
    return { success: true, result: selectRelevantContext(kb.rawContext, query) };
  }
}

/** Same question asked again (ignoring case and punctuation) counts up instead of adding a row. */
async function recordKnowledgeGap(accountId: string, agentId: string, question: string) {
  const text = question.trim().slice(0, 300);
  const normalized = text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
  if (!normalized) return { success: false, error: 'No question given.' };
  try {
    await db.knowledgeGap.upsert({
      where: { agentId_normalized: { agentId, normalized } },
      create: { accountId, agentId, question: text, normalized },
      update: { count: { increment: 1 }, lastAskedAt: new Date(), status: 'OPEN' },
    });
  } catch (err) {
    console.error('[tools] could not record a knowledge gap:', err);
  }
  return { success: true, result: 'Noted for the team. Tell the customer you don’t have that detail and offer to pass them to a person.' };
}
