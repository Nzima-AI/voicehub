import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { hasRole } from '@/lib/rbac';
import { searchAvailableNumbers } from '@/lib/twilioNumbers';
import { safeErrorResponse } from '@/lib/apiError';

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;
  if (!hasRole(role, 'AGENT_MANAGER')) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }

  const { areaCode } = await req.json();

  try {
    const numbers = await searchAvailableNumbers(areaCode);
    return NextResponse.json({ numbers });
  } catch (err) {
    return safeErrorResponse(err, 'Number search failed — check Twilio credentials and try again.');
  }
}
