import { getServerSession } from 'next-auth';
import { NextRequest, NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import { checkRateLimit } from '@/lib/rateLimit';
import { importKnowledgeSource } from '@/lib/knowledgeSources';

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || req.headers.get('origin') !== req.nextUrl.origin) {
    return NextResponse.json({ error: 'Sign in from the knowledge base dashboard.' }, { status: 403 });
  }
  const { activeAccountId: accountId, userId } = session;
  const member = await db.accountUser.findUnique({ where: { accountId_userId: { accountId, userId } } });
  if (!hasRole(member?.role, 'AGENT_MANAGER')) return NextResponse.json({ error: 'Agent manager access is required.' }, { status: 403 });

  const { url } = (await req.json().catch(() => null)) ?? {};
  if (typeof url !== 'string' || url.length > 2048) return NextResponse.json({ error: 'Enter a public page URL.' }, { status: 400 });
  const limit = await checkRateLimit(`knowledge_source:${accountId}`, { limit: 10, windowMs: 60_000 });
  if (!limit.allowed) return NextResponse.json({ error: 'Too many imports. Try again shortly.' }, { status: 429 });

  try {
    return NextResponse.json(await importKnowledgeSource(url));
  } catch (err) {
    const message = err instanceof Error && /^(Use |The (page|URL|remote))/.test(err.message)
      ? err.message : 'Could not read this page. Use the final public HTTPS URL or paste its content.';
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
