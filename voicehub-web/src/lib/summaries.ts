import { db } from './db';
import { modelParams, resolveLlm } from './llmProviders';

type Turn = { role: string; text: string };

const PROMPT =
  'Summarise this customer service conversation for the business’s staff in at most three short sentences: ' +
  'what the customer wanted, what was done or promised, and anything still open. Plain English, no preamble, ' +
  'no bullet points. Use the customer’s details only as they appear in the conversation.';

/** A short staff-facing summary, or null when there's nothing to summarise or no AI is connected. */
async function summarise(turns: Turn[], provider: string | null, model: string | null): Promise<string | null> {
  const lines = turns.filter((t) => t.text?.trim()).map((t) => `${t.role === 'user' || t.role === 'caller' ? 'Customer' : t.role === 'staff' ? 'Team' : 'Agent'}: ${t.text.trim()}`);
  if (lines.length < 2) return null;
  const llm = resolveLlm(provider, model);
  if (!llm.apiKey) return null;
  const res = await fetch(llm.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${llm.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: llm.model, ...modelParams(llm.model), temperature: 0.2, max_tokens: 400,
      messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: lines.join('\n').slice(-12_000) }],
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Summary request failed: ${res.status}`);
  const data = await res.json();
  return (data.choices?.[0]?.message?.content as string | undefined)?.trim().slice(0, 1200) || null;
}

/** After a call ends. Never throws: a missing summary must not affect the call record. */
export async function summariseCall(callId: string) {
  try {
    const call = await db.call.findUnique({ where: { id: callId }, include: { transcript: true, agent: { select: { llmProvider: true, llmModel: true } } } });
    if (!call?.transcript || call.summary) return;
    const summary = await summarise((call.transcript.turns as unknown as Turn[]) ?? [], call.agent.llmProvider, call.agent.llmModel);
    if (summary) await db.call.update({ where: { id: callId }, data: { summary } });
  } catch (err) {
    console.error('[summaries] call summary failed:', err);
  }
}

/** When a chat thread is closed. Never throws. */
export async function summariseConversation(conversationId: string) {
  try {
    const c = await db.conversation.findUnique({ where: { id: conversationId }, include: { agent: { select: { llmProvider: true, llmModel: true } } } });
    if (!c) return;
    const summary = await summarise((c.turns as unknown as Turn[]) ?? [], c.agent.llmProvider, c.agent.llmModel);
    if (summary) await db.conversation.update({ where: { id: conversationId }, data: { summary } });
  } catch (err) {
    console.error('[summaries] conversation summary failed:', err);
  }
}
