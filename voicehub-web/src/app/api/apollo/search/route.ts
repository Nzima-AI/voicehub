import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { searchApolloPeople } from '@/lib/apollo';
import { decryptSecret } from '@/lib/secretCrypto';
import { safeErrorResponse } from '@/lib/apiError';

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

  const accountId = (session as any).activeAccountId;
  const connection = await db.apolloConnection.findUnique({ where: { accountId } });
  if (!connection) {
    return NextResponse.json({ error: 'Connect your Apollo account first under Settings.' }, { status: 400 });
  }

  const filters = await req.json();

  try {
    const apiKey = decryptSecret(connection.apiKey);
    const leads = await searchApolloPeople(apiKey, filters);
    return NextResponse.json({ leads });
  } catch (err) {
    return safeErrorResponse(err, 'Apollo search failed — check your API key under Settings and try again.');
  }
}
