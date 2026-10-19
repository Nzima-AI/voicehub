import { AgentToolConfig } from '@/types/tool';

/**
 * The LLM only ever sees name/description/parameters in standard OpenAI
 * function-calling shape — it never sees `handler` (webhook URLs, static
 * responses, etc.). That routing info stays server-side and is looked up
 * again in the calls/events route when a tool call actually needs executing.
 */
export function toOpenAiFunctionDef(tool: AgentToolConfig) {
  const properties: Record<string, { type: string; description: string }> = {};
  const required: string[] = [];

  for (const param of tool.parameters) {
    properties[param.name] = { type: param.type, description: param.description };
    if (param.required) required.push(param.name);
  }

  return {
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: { type: 'object', properties, required },
    },
  };
}

export function toOpenAiFunctionDefs(tools: AgentToolConfig[]) {
  return tools.map(toOpenAiFunctionDef);
}

/**
 * Not a tenant-configured tool — auto-appended to an agent's tools array
 * (by resolve/route.ts for voice, textChatEngine.ts for WhatsApp/webchat)
 * whenever that agent has a knowledge base attached, so the LLM can pull
 * specific information on demand mid-conversation. This is what actually
 * solves per-turn retrieval for voice: the runtime fixes its system prompt
 * once at call start with no mechanism to refresh it, but a tool call
 * works mid-call exactly like any other tool already does.
 */
export function getSearchKnowledgeBaseToolDef() {
  return {
    type: 'function',
    function: {
      name: 'search_knowledge_base',
      description:
        "Searches this agent's knowledge base for information relevant to the caller's question. " +
        'Use this whenever you need specific details you were not already given — pricing, policies, ' +
        'procedures, anything the caller asks about that might be documented.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: "The caller's question or the topic to search for." },
        },
        required: ['query'],
      },
    },
  };
}
