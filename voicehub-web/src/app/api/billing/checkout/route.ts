import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { buildPayfastCheckoutUrl } from '@/lib/payfast';
import { getTierConfig } from '@/lib/pricing';
import { PlanTier } from '@prisma/client';

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

  // Submitted as a plain HTML form (see dashboard/billing/page.tsx) so this
  // is form-encoded, not JSON — and the response is a redirect straight to
  // PayFast's hosted checkout rather than a JSON body the browser can't act on.
  const formData = await req.formData();
  const accountId = String(formData.get('accountId') ?? '');
  const plan = String(formData.get('plan') ?? '');

  const activeAccountId = (session as any).accounts?.some((a: any) => a.accountId === accountId)
    ? accountId
    : null;
  if (!activeAccountId) return NextResponse.json({ error: 'No access to this account' }, { status: 403 });

  const tier = getTierConfig(plan as PlanTier);
  if (tier.priceZarPerMonth === null) {
    return NextResponse.json({ error: 'This plan requires contacting sales, not self-serve checkout' }, { status: 400 });
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://voicehub.example.com';

  const checkoutUrl = buildPayfastCheckoutUrl({
    accountId: activeAccountId,
    planTier: tier.tier,
    amountZar: tier.priceZarPerMonth,
    itemName: `VoiceHub ${tier.label} plan`,
    returnUrl: `${baseUrl}/dashboard/billing?status=success`,
    cancelUrl: `${baseUrl}/dashboard/billing?status=cancelled`,
    notifyUrl: `${baseUrl}/api/billing/payfast/itn`,
    buyerEmail: (session as any).email ?? '',
  });

  return NextResponse.redirect(checkoutUrl, { status: 303 });
}
