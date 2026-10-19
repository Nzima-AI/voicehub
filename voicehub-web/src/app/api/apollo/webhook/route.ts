import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { extractPhoneFromWebhookPayload } from '@/lib/apollo';

/**
 * Apollo posts here when an async phone reveal finishes — see the
 * PendingPhoneReveal model and /api/apollo/reveal-phone. Authenticated by
 * the unguessable `token` query param rather than a signature header:
 * Apollo doesn't document a webhook-signing scheme the way Meta/PayFast
 * do, so a per-request unguessable URL is the practical substitute here.
 * If Apollo does sign these (check their current docs before trusting
 * this at real volume) — add verification the same way
 * verifyWhatsappSignature/verifyPayfastItnSignature do it.
 */
export async function POST(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token');
  if (!token) return new Response('Missing token', { status: 400 });

  const pending = await db.pendingPhoneReveal.findUnique({ where: { webhookToken: token } });
  if (!pending) return new Response('Unknown or expired token', { status: 404 });

  const payload = await req.json().catch(() => null);
  const phone = payload ? extractPhoneFromWebhookPayload(payload) : null;

  await db.pendingPhoneReveal.update({
    where: { id: pending.id },
    data: phone
      ? { status: 'RESOLVED', phone, resolvedAt: new Date() }
      : { status: 'EXPIRED', resolvedAt: new Date() }, // Apollo responded but had nothing — don't leave it PENDING forever
  });

  return new Response('OK', { status: 200 });
}
