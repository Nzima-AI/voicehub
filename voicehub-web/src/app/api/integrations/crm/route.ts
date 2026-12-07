import { getServerSession } from 'next-auth';
import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import { checkRateLimit } from '@/lib/rateLimit';
import { isCrmProvider } from '@/lib/crmOptions';
import { crmSettings, lookupCrm, lookupSavedCrm, storeCrm } from '@/lib/crm';

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || req.headers.get('origin') !== req.nextUrl.origin) {
    return NextResponse.json({ error: 'Sign in from the integrations dashboard.' }, { status: 403 });
  }

  const accountId = session.activeAccountId;
  const member = await db.accountUser.findUnique({ where: { accountId_userId: { accountId, userId: session.userId } } });
  if (!hasRole(member?.role, 'ADMIN')) return NextResponse.json({ error: 'Administrator access is required.' }, { status: 403 });

  const body = await req.json().catch(() => null);
  if (!isCrmProvider(body?.provider) || !['connect', 'test', 'disconnect'].includes(body.action)) {
    return NextResponse.json({ error: 'Select a CRM and an action.' }, { status: 400 });
  }
  const provider = body.provider;
  if (body.action === 'disconnect') {
    await db.connection.deleteMany({ where: { accountId, kind: `crm_${provider}` } });
    return NextResponse.json({ connected: false });
  }

  const limit = await checkRateLimit(`crm_settings:${accountId}`, { limit: 15, windowMs: 60_000 });
  if (!limit.allowed) return NextResponse.json({ error: 'Too many tests. Try again shortly.' }, { status: 429 });

  try {
    const input = { email: body.email, reference: typeof body.reference === 'string' ? body.reference : undefined };
    if (body.action === 'test') return NextResponse.json({ result: await lookupSavedCrm(accountId, provider, input) });
    const { config, secret } = crmSettings(provider, body.fields ?? {});
    const result = await lookupCrm(provider, config, secret, input);
    await storeCrm(accountId, provider, config, secret, session.user?.email ?? null);
    return NextResponse.json({ connected: true, result });
  } catch (err) {
    const message = err instanceof ZodError ? 'Check the required fields and test email address.'
      : err instanceof Error && /^(Enter |Use |The provider |Zoho returned|This CRM)/.test(err.message) ? err.message
      : 'The CRM could not be reached. Check the credentials and provider URL.';
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
