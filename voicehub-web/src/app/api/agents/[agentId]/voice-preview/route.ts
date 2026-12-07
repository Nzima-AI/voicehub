import { createCipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { getServerSession } from 'next-auth';
import { NextRequest, NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { checkRateLimit } from '@/lib/rateLimit';
import { getRoleForAccount, hasRole } from '@/lib/rbac';

export async function POST(req: NextRequest, { params }: { params: { agentId: string } }) {
  const session = await getServerSession(authOptions);
  const accountId = session?.activeAccountId;
  if (!accountId || !hasRole(getRoleForAccount(session.accounts, accountId), 'AGENT_MANAGER')) {
    return NextResponse.json({ error: 'Agent manager access is required.' }, { status: 403 });
  }

  const origin = req.nextUrl.origin;
  if (req.headers.get('origin') !== origin) {
    return NextResponse.json({ error: 'Open the preview from your VoiceUp dashboard.' }, { status: 403 });
  }

  const secret = process.env.RUNTIME_API_SECRET;
  const runtime = process.env.RUNTIME_PUBLIC_URL;
  if (!secret || !runtime) {
    return NextResponse.json({ error: 'The voice runtime is not configured.' }, { status: 503 });
  }

  const agent = await db.agent.findFirst({
    where: { id: params.agentId, accountId, isActive: true },
    select: {
      systemPrompt: true, firstMessage: true, llmProvider: true, llmModel: true, ttsVoiceId: true,
      knowledgeBase: { select: { rawContext: true } },
    },
  });
  if (!agent) return NextResponse.json({ error: 'Active agent not found.' }, { status: 404 });

  const limit = await checkRateLimit(`voice_preview:${accountId}`, { limit: 10, windowMs: 600_000 });
  if (!limit.allowed) return NextResponse.json({ error: 'Too many previews. Try again shortly.' }, { status: 429 });

  const url = new URL('/voice-preview', runtime);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  const iv = randomBytes(12);
  const key = createHash('sha256').update('voice-preview:' + secret).digest();
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const payload = JSON.stringify({
    id: randomUUID(),
    origin,
    expires: Date.now() + 60_000,
    agent: {
      system_prompt: agent.systemPrompt,
      first_message: agent.firstMessage,
      llm: { provider: agent.llmProvider, model: agent.llmModel },
      tts: { voice_id: agent.ttsVoiceId || undefined },
      knowledge_base_context: (agent.knowledgeBase?.rawContext ?? '').slice(0, 4000),
    },
  });
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  const ticket = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
  return NextResponse.json({ url: url.href, ticket }, { headers: { 'Cache-Control': 'no-store' } });
}
