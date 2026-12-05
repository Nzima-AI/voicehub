import { toOpenAiFunctionDefs, getSearchKnowledgeBaseToolDef, getReportKnowledgeGapToolDef } from './toolSchema';
import { executeAgentTool } from './toolDispatch';
import { selectRelevantContext, retrieveRelevantChunks } from './knowledgeBase';
import { AgentToolConfig } from '@/types/tool';
import { modelParams, resolveLlm } from './llmProviders';
import { NotConfiguredError } from './integrations';
import { languageInstruction } from './languages';

/** 'staff' is a team member replying after a handover — sent to the model as an assistant turn. */
export interface ChatTurn {
  role: 'user' | 'assistant' | 'staff';
  text: string;
  t: number;
}

/** Bounds how much history we keep per conversation — mirrors the cap the widget script keeps client-side. */
const MAX_STORED_TURNS = 40;
export function trimTurns(turns: ChatTurn[]): ChatTurn[] {
  return turns.slice(-MAX_STORED_TURNS);
}

interface AgentForChat {
  id: string;
  accountId: string;
  systemPrompt: string;
  llmProvider?: string | null;
  llmModel: string;
  tools: unknown;
  knowledgeBaseId?: string | null;
  knowledgeBaseContext?: string;
  language?: string;
  matchCustomerLanguage?: boolean;
}

/**
 * Text-channel counterpart to the voice runtime's llmEngine.js. No audio, no
 * sentence-by-sentence streaming — WhatsApp/webchat just need one complete
 * reply per turn — but the same tool-calling loop against the same
 * tenant-configured tools (src/lib/toolDispatch.ts), so a tool behaves
 * identically whether it was triggered by a phone call or a WhatsApp message.
 */
export async function generateChatReply(
  agent: AgentForChat,
  history: ChatTurn[],
  userMessage: string,
  conversationId?: string
): Promise<string> {
  const tools = (agent.tools as unknown as AgentToolConfig[]) ?? [];
  const toolDefs = toOpenAiFunctionDefs(tools);
  if (agent.knowledgeBaseId) toolDefs.push(getSearchKnowledgeBaseToolDef());
  // only live conversations record gaps; a practice run has no conversation
  if (conversationId) toolDefs.push(getReportKnowledgeGapToolDef());

  // Real semantic search first (this function runs fresh every turn with
  // the actual user message, so per-turn relevance is fully available
  // here, unlike voice) — falls back to keyword overlap over the raw text
  // if the KB isn't indexed yet or embeddings are unavailable. Either way,
  // this is just the eager baseline; search_knowledge_base (above) lets
  // the model pull more beyond whatever fits here.
  let relevantKb = '';
  if (agent.knowledgeBaseId) {
    try {
      relevantKb = await retrieveRelevantChunks(agent.knowledgeBaseId, userMessage);
    } catch {
      relevantKb = agent.knowledgeBaseContext ? selectRelevantContext(agent.knowledgeBaseContext, userMessage) : '';
    }
  }

  const messages: any[] = [
    {
      role: 'system',
      content: (relevantKb
        ? `${agent.systemPrompt}\n\nReference knowledge (use only if relevant, never invent facts not here):\n${relevantKb}`
        : agent.systemPrompt) + languageInstruction(agent.language ?? 'en', agent.matchCustomerLanguage ?? true, 'chat'),
    },
    ...history.map((t) => ({ role: t.role === 'staff' ? 'assistant' : t.role, content: t.text })),
    { role: 'user', content: userMessage },
  ];

  const llm = resolveLlm(agent.llmProvider, agent.llmModel);
  if (!llm.apiKey) throw new NotConfiguredError('llm', 'No AI provider is connected yet. Add GROQ_API_KEY or OPENAI_API_KEY.');

  // Cap tool-calling rounds so a misbehaving tool can't loop forever.
  for (let round = 0; round < 4; round++) {
    const res = await fetch(llm.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${llm.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: llm.model,
        ...modelParams(llm.model),
        messages,
        tools: toolDefs.length ? toolDefs : undefined,
        tool_choice: toolDefs.length ? 'auto' : undefined,
        temperature: 0.4,
      }),
    });

    if (!res.ok) {
      throw new Error(`LLM request failed: ${res.status} ${await res.text().catch(() => '')}`);
    }

    const data = await res.json();
    const choice = data.choices?.[0]?.message;
    if (!choice) throw new Error('LLM returned no choices');

    if (choice.tool_calls?.length) {
      messages.push({ role: 'assistant', content: null, tool_calls: choice.tool_calls });

      for (const tc of choice.tool_calls) {
        const args = JSON.parse(tc.function.arguments || '{}');
        const result = await executeAgentTool({
          agentId: agent.id,
          toolName: tc.function.name,
          args,
          accountId: agent.accountId,
          conversationId,
        });
        messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(result) });
      }
      continue; // let the model turn the tool result into a reply
    }

    return choice.content?.trim() || "Sorry, I didn't quite catch that — could you rephrase?";
  }

  return "I'm having trouble completing that request right now — let me get a team member to help.";
}
