import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

  const accountId = (session as any).activeAccountId;
  const pendingId = req.nextUrl.searchParams.get('pendingId');
  if (!pendingId) return NextResponse.json({ error: 'pendingId is required' }, { status: 400 });

  const pending = await db.pendingPhoneReveal.findFirst({
    where: { id: pendingId, accountId }, // scoped — can't poll another tenant's reveal
  });
  if (!pending) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  return NextResponse.json({
    status: pending.status,
    phone: pending.status === 'RESOLVED' ? pending.phone : null,
  });
}
