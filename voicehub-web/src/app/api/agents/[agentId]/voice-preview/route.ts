import { createCipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { getServerSession } from 'next-auth';
import { NextRequest, NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { checkRateLimit } from '@/lib/rateLimit';
import { hasRole } from '@/lib/rbac';
import { getSearchKnowledgeBaseToolDef } from '@/lib/toolSchema';
import { isCrmProvider } from '@/lib/crmOptions';

export async function POST(req: NextRequest, { params }: { params: { agentId: string } }) {
  const session = await getServerSession(authOptions);
  const accountId = session?.activeAccountId;
  const member = session && accountId ? await db.accountUser.findUnique({
    where: { accountId_userId: { accountId, userId: session.userId } },
  }) : null;
  if (!accountId || !hasRole(member?.role, 'AGENT_MANAGER')) {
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

  const { crm } = (await req.json().catch(() => null)) ?? {};
  if (crm && crm !== 'demo') {
    if (!hasRole(member?.role, 'ADMIN') || !isCrmProvider(crm)) {
      return NextResponse.json({ error: 'Administrator access is required to preview a connected CRM.' }, { status: 403 });
    }
    const connection = await db.connection.findUnique({ where: { accountId_kind: { accountId, kind: `crm_${crm}` } }, select: { id: true } });
    if (!connection) return NextResponse.json({ error: 'Connect this CRM in Integrations first.' }, { status: 404 });
  }

  const tools: object[] = agent.knowledgeBase ? [getSearchKnowledgeBaseToolDef()] : [];
  if (crm) {
    tools.push({
      type: 'function',
      function: {
        name: 'lookup_crm',
        description: crm === 'demo' || crm === 'webhook'
          ? 'Read a test contact by exact email or find a test case status with its reference and email. Ask for the email if missing.'
          : 'Check whether an exact test email matches a contact in the connected CRM. Ask for the email if missing.',
        parameters: {
          type: 'object',
          properties: {
            email: { type: 'string', description: 'Exact email address provided by the caller' },
            reference: { type: 'string', description: 'Complete test case reference, including any spoken prefix, when supported by the connector' },
          },
          required: ['email'],
        },
      },
    });
  }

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
      account_id: accountId,
      agent_id: params.agentId,
      preview_crm: crm || undefined,
      tools,
      system_prompt: agent.systemPrompt + (agent.knowledgeBase
        ? '\nUse the knowledge-base search tool for product, FAQ or policy questions. Ground your answer in the returned material and say when the detail is missing.'
        : '') + (crm
        ? '\nUse the CRM lookup tool when asked about a contact or case. Confirm a spoken email if it is ambiguous. Never guess CRM results.'
        : ''),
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
