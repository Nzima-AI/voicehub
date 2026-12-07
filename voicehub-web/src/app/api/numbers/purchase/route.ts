import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { hasRole } from '@/lib/rbac';
import { purchaseNumber } from '@/lib/twilioNumbers';
import { db } from '@/lib/db';
import { safeErrorResponse } from '@/lib/apiError';
import { overLimit } from '@/lib/plan';

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;
  if (!hasRole(role, 'AGENT_MANAGER')) {
    return NextResponse.json({ error: 'Insufficient permissions.' }, { status: 403 });
  }

  const { phoneNumber, label, agentId } = await req.json();
  if (typeof phoneNumber !== 'string' || !/^\+[1-9]\d{6,14}$/.test(phoneNumber)) {
    return NextResponse.json({ error: 'Enter a phone number in international format.' }, { status: 400 });
  }

  const limit = await overLimit(accountId, 'numbers');
  if (limit) return NextResponse.json({ error: limit }, { status: 402 });

  let confirmedNumber: string;
  try {
    confirmedNumber = await purchaseNumber(phoneNumber, accountId);
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && (err.code === 21631 || err.code === 21649)) {
      return NextResponse.json(
        { error: 'Twilio requires a qualifying address or approved regulatory bundle for this number. Contact your VoiceUp administrator to complete the setup.' },
        { status: 422 },
      );
    }
    return safeErrorResponse(err, 'Purchase failed — the number was not bought. Try again or pick a different one.');
  }

  // The Twilio purchase has DEFINITELY succeeded past this point — a
  // failure from here on is a DB problem, not a Twilio one, and the tenant
  // needs the confirmed E.164 to recover manually (add it under "Add a
  // number manually") rather than a generic error that hides that the
  // purchase actually went through.
  try {
    const created = await db.phoneNumber.create({
      data: { accountId, e164: confirmedNumber, label: label || null, agentId: agentId || null },
    });
    return NextResponse.json({ number: created });
  } catch (err) {
    console.error('[numbers/purchase] Twilio purchase succeeded but DB write failed:', err);
    return NextResponse.json(
      {
        error: `The number ${confirmedNumber} was purchased successfully, but saving it here failed. ` +
          `Add it manually under "Add a number manually" using that exact number so it isn't orphaned.`,
      },
      { status: 500 }
    );
  }
}
