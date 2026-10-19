import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { revealApolloPersonPhone } from '@/lib/apollo';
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

  const { apolloPersonId } = await req.json();
  if (!apolloPersonId) return NextResponse.json({ error: 'apolloPersonId is required' }, { status: 400 });

  // Create the pending record BEFORE calling Apollo, so its unguessable
  // webhookToken exists in time to hand to Apollo as the callback URL —
  // if the reveal turns out to be synchronous, this row is just resolved
  // immediately below instead of sitting around as PENDING forever.
  const pending = await db.pendingPhoneReveal.create({
    data: { accountId, apolloPersonId },
  });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://your-app.vercel.app';
  const webhookUrl = `${appUrl}/api/apollo/webhook?token=${pending.webhookToken}`;

  try {
    const apiKey = decryptSecret(connection.apiKey);
    const phone = await revealApolloPersonPhone(apiKey, apolloPersonId, webhookUrl);

    if (phone) {
      await db.pendingPhoneReveal.update({
        where: { id: pending.id },
        data: { status: 'RESOLVED', phone, resolvedAt: new Date() },
      });
      return NextResponse.json({ phone });
    }

    // No number came back synchronously — leave the PENDING row in place;
    // Apollo may still POST it to webhookUrl shortly. The client polls
    // /api/apollo/reveal-status for this pendingId.
    return NextResponse.json({
      phone: null,
      pending: true,
      pendingId: pending.id,
      note: 'Apollo did not return a number immediately — this can happen on plans where phone reveal is asynchronous. Checking for an update...',
    });
  } catch (err) {
    await db.pendingPhoneReveal.delete({ where: { id: pending.id } }).catch(() => {});
    return safeErrorResponse(err, 'Apollo reveal failed — check your API key under Settings and try again.');
  }
}
