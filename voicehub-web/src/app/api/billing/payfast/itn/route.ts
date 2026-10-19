import { NextRequest } from 'next/server';
import { verifyPayfastItnSignature, isValidPayfastSourceIp, confirmItnWithPayfast } from '@/lib/payfast';
import { db } from '@/lib/db';
import { checkRateLimit } from '@/lib/rateLimit';
import { PlanTier } from '@prisma/client';

/**
 * PayFast POSTs form-encoded data here after a successful (or failed)
 * payment. Three independent checks before this is trusted enough to touch
 * billing state — signature, source IP, and PayFast's own validate
 * round-trip — all three are part of PayFast's own integration guide, not
 * extra caution on our part.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const payload: Record<string, string> = {};
  new URLSearchParams(rawBody).forEach((value, key) => { payload[key] = value; });

  // 1. Signature check.
  if (!verifyPayfastItnSignature(payload)) {
    return new Response('Invalid signature', { status: 403 });
  }

  // 2. Source IP check — resolves PayFast's published hostnames and confirms
  // this request actually came from one of their servers.
  const sourceIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? req.ip ?? '';
  if (!(await isValidPayfastSourceIp(sourceIp))) {
    return new Response('Untrusted source IP', { status: 403 });
  }

  // 3. Validate round-trip — post the exact payload back to PayFast and
  // require a literal "VALID" response. Catches a replayed/forged request
  // built from a leaked passphrase that would otherwise pass check #1.
  if (!(await confirmItnWithPayfast(rawBody))) {
    return new Response('PayFast validate check failed', { status: 403 });
  }

  const accountId = payload.m_payment_id;

  // Defense-in-depth, not the primary defense — the three checks above
  // already restrict genuine callers to PayFast's own servers with a
  // correct signature. This just caps how many times billing state can be
  // touched for one account in a short window, in case any of those three
  // is ever bypassed (e.g. a compromised passphrase).
  const rateCheck = await checkRateLimit(`payfast_itn:${accountId}`, { limit: 10, windowMs: 60 * 60 * 1000 });
  if (!rateCheck.allowed) {
    return new Response('Rate limited', { status: 429 });
  }

  const paymentStatus = payload.payment_status; // "COMPLETE" | "FAILED" | "CANCELLED"
  const planTier = (payload.custom_str1 as PlanTier) || 'STARTER';

  if (paymentStatus === 'COMPLETE') {
    const currentPeriodEnd = new Date();
    currentPeriodEnd.setMonth(currentPeriodEnd.getMonth() + 1);

    await db.subscription.upsert({
      where: { accountId },
      create: {
        accountId,
        plan: planTier,
        status: 'ACTIVE',
        payfastToken: payload.token ?? null,
        currentPeriodEnd,
      },
      update: {
        plan: planTier,
        status: 'ACTIVE',
        payfastToken: payload.token ?? undefined,
        currentPeriodEnd,
      },
    });
  }

  // PayFast expects a bare 200 OK, not a JSON body.
  return new Response('OK', { status: 200 });
}
