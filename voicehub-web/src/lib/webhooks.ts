import crypto from 'crypto';
import { waitUntil } from '@vercel/functions';
import { db } from './db';
import { checkWebhookUrl } from './apiKeys';

/** Events a workspace can subscribe its own systems to. */
export const WEBHOOK_EVENTS = [
  { value: 'conversation.handed_over', label: 'A conversation needs a person' },
  { value: 'ticket.created', label: 'Ticket created' },
  { value: 'ticket.updated', label: 'Ticket status changed' },
  { value: 'lead.created', label: 'Lead created' },
  { value: 'lead.updated', label: 'Lead stage changed' },
  { value: 'call.ended', label: 'Call ended' },
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number]['value'];

const MAX_ATTEMPTS = 6;
const BACKOFF_MIN = [1, 5, 15, 60, 240]; // minutes before attempts 2..6

export const signWebhook = (secret: string, body: string) => crypto.createHmac('sha256', secret).update(body).digest('hex');

/** Posts one delivery and records the outcome; schedules a retry when it fails. */
export async function attemptDelivery(deliveryId: string) {
  const delivery = await db.webhookDelivery.findUnique({ where: { id: deliveryId }, include: { webhook: true } });
  if (!delivery || delivery.status === 'DELIVERED' || !delivery.webhook.active) return;
  const body = JSON.stringify({ id: delivery.id, event: delivery.event, created_at: delivery.createdAt.toISOString(), data: delivery.payload });
  const attempts = delivery.attempts + 1;
  let responseCode: number | null = null;
  let error: string | null = null;
  try {
    const blocked = await checkWebhookUrl(delivery.webhook.url);
    if (blocked) throw new Error(blocked);
    const res = await fetch(delivery.webhook.url, {
      redirect: 'manual',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-VoiceHub-Event': delivery.event,
        'X-VoiceHub-Delivery': delivery.id,
        'X-VoiceHub-Signature': signWebhook(delivery.webhook.secret, body),
      },
      body,
      signal: AbortSignal.timeout(5000),
    });
    responseCode = res.status;
    if (!res.ok) error = `Responded ${res.status}`;
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }
  const delivered = !error;
  await db.webhookDelivery.update({
    where: { id: delivery.id },
    data: {
      attempts, responseCode, error,
      status: delivered ? 'DELIVERED' : attempts >= MAX_ATTEMPTS ? 'FAILED' : 'PENDING',
      deliveredAt: delivered ? new Date() : null,
      nextAttemptAt: delivered || attempts >= MAX_ATTEMPTS ? null : new Date(Date.now() + BACKOFF_MIN[attempts - 1] * 60_000),
    },
  });
}

/**
 * Records an event for every active endpoint that wants it and starts
 * delivering after the response is sent, so a slow customer server never
 * slows a customer's reply. Retries run from the scheduled job.
 */
export async function emitEvent(accountId: string, event: WebhookEvent, data: Record<string, unknown>) {
  try {
    const hooks = await db.tenantWebhook.findMany({ where: { accountId, active: true } });
    const wanted = hooks.filter((h) => h.events.includes(event) || h.events.includes('*'));
    if (!wanted.length) return;
    const deliveries = await Promise.all(wanted.map((h) =>
      db.webhookDelivery.create({ data: { webhookId: h.id, event, payload: data as any, nextAttemptAt: new Date() } })
    ));
    waitUntil(Promise.allSettled(deliveries.map((d) => attemptDelivery(d.id))));
  } catch (err) {
    console.error('[webhooks] could not record an event:', err);
  }
}

/** Called by the scheduled job: retries deliveries whose wait is over. */
export async function retryDueDeliveries(limit = 50) {
  const due = await db.webhookDelivery.findMany({
    where: { status: 'PENDING', nextAttemptAt: { lte: new Date() } },
    orderBy: { nextAttemptAt: 'asc' },
    take: limit,
    select: { id: true },
  });
  await Promise.allSettled(due.map((d) => attemptDelivery(d.id)));
  return due.length;
}
