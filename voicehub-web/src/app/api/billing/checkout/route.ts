import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { buildPayfastCheckoutUrl, payfastReady } from '@/lib/payfast';
import { PRICING_TIERS } from '@/lib/pricing';
import { TOPUP_PACKS } from '@/lib/credit';
import { getRoleForAccount, hasRole } from '@/lib/rbac';

export async function POST(req: NextRequest) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
  // Submitted as a plain HTML form (see dashboard/billing/page.tsx), so every
  // outcome is a redirect: to PayFast, or back to billing with a status the
  // page explains, never a JSON body the browser would show raw.
  const back = (status: string) => NextResponse.redirect(`${baseUrl}/dashboard/billing?status=${status}`, { status: 303 });

  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.redirect(`${baseUrl}/signin`, { status: 303 });

  const formData = await req.formData();
  const accountId = String(formData.get('accountId') ?? '');
  const plan = String(formData.get('plan') ?? '');

  const role = getRoleForAccount((session as any).accounts, accountId);
  if (!role) return back('no_access');
  // Only the people who own the bill can change it.
  if (!hasRole(role, 'ADMIN')) return back('not_allowed');

  // pay as you go: a once-off top-up of one of the fixed amounts
  const topUp = plan === 'PAYG' ? Number(formData.get('amount')) : null;
  if (topUp !== null && !(TOPUP_PACKS as readonly number[]).includes(topUp)) return back('bad_amount');
  const tier = PRICING_TIERS.find((t) => t.tier === plan);
  if (!tier || (tier.priceZarPerMonth === null && topUp === null)) return back('contact_sales');

  const ready = payfastReady();
  if (!ready.ok) {
    console.error('[billing] checkout blocked:', ready.reason);
    return back('not_configured');
  }

  if (topUp !== null) {
    return NextResponse.redirect(buildPayfastCheckoutUrl({
      accountId,
      planTier: 'PAYG',
      amountZar: topUp,
      itemName: `VoiceHub call credit R${topUp}`,
      returnUrl: `${baseUrl}/dashboard/billing?status=topped_up`,
      cancelUrl: `${baseUrl}/dashboard/billing?status=cancelled`,
      notifyUrl: `${baseUrl}/api/billing/payfast/itn`,
      buyerEmail: (session as any).email ?? '',
      recurring: false,
    }), { status: 303 });
  }

  const checkoutUrl = buildPayfastCheckoutUrl({
    accountId,
    planTier: tier.tier,
    amountZar: tier.priceZarPerMonth!,
    itemName: `VoiceHub ${tier.label} plan`,
    returnUrl: `${baseUrl}/dashboard/billing?status=success`,
    cancelUrl: `${baseUrl}/dashboard/billing?status=cancelled`,
    notifyUrl: `${baseUrl}/api/billing/payfast/itn`,
    buyerEmail: (session as any).email ?? '',
  });

  return NextResponse.redirect(checkoutUrl, { status: 303 });
}
