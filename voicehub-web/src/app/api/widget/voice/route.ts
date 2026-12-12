import { NextRequest, NextResponse } from 'next/server';
import { issueBrowserVoiceTicket } from '@/lib/browserVoice';
import { checkRateLimit } from '@/lib/rateLimit';
import { getSearchKnowledgeBaseToolDef } from '@/lib/toolSchema';
import { loadWidgetVoice } from '@/lib/widgetVoice';

export async function POST(req: NextRequest) {
  const origin = req.nextUrl.origin;
  if (req.headers.get('origin') !== origin) {
    return NextResponse.json({ error: 'Open the voice assistant in your browser.' }, { status: 403 });
  }

  const secret = process.env.RUNTIME_API_SECRET;
  const runtime = process.env.RUNTIME_PUBLIC_URL;
  if (!secret || !runtime) {
    return NextResponse.json({ error: 'Voice is temporarily unavailable. Please use chat.' }, { status: 503 });
  }

  const { token } = (await req.json().catch(() => null)) ?? {};
  if (typeof token !== 'string' || !/^[a-z0-9-]{1,100}$/i.test(token)) {
    return NextResponse.json({ error: 'Invalid widget link.' }, { status: 400 });
  }

  const ip = req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const windowMs = 600_000;
  if (!(await checkRateLimit(`widget_voice_ip:${ip}`, { limit: 5, windowMs })).allowed) {
    return NextResponse.json({ error: 'Too many voice sessions. Please use chat or try again shortly.' }, { status: 429 });
  }

  const agent = await loadWidgetVoice(token);
  if (!agent) {
    return NextResponse.json({ error: 'This voice assistant is unavailable.' }, { status: 404 });
  }
  if (!(await checkRateLimit(`widget_voice_account:${agent.accountId}`, { limit: 30, windowMs })).allowed) {
    return NextResponse.json({ error: 'Voice is busy. Please use chat or try again shortly.' }, { status: 429 });
  }

  const tools = agent.knowledgeBase ? [getSearchKnowledgeBaseToolDef()] : [];
  const systemPrompt = agent.systemPrompt + '\nYou are speaking with a website visitor. Keep replies brief. Use the company knowledge base for product and policy questions when available. For a record lookup, booking, or a staff member, direct the visitor back to the website chat.';
  return NextResponse.json(issueBrowserVoiceTicket(origin, {
    account_id: agent.accountId,
    agent_id: agent.id,
    tools,
    system_prompt: systemPrompt,
    first_message: agent.firstMessage,
    llm: { provider: agent.llmProvider, model: agent.llmModel },
    tts: { voice_id: agent.ttsVoiceId || undefined },
    knowledge_base_context: (agent.knowledgeBase?.rawContext ?? '').slice(0, 4000),
  }, runtime, secret), { headers: { 'Cache-Control': 'no-store' } });
}
