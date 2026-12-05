'use server';

import crypto from 'crypto';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { logActivity } from '@/lib/activity';
import { createApiKey, checkWebhookUrl } from '@/lib/apiKeys';
import { WEBHOOK_EVENTS, attemptDelivery } from '@/lib/webhooks';

const PATH = '/dashboard/settings/developers';

async function admin() {
  const w = await getWorkspace();
  if (!w.can('ADMIN')) throw new Error('Only an owner or admin can manage API keys and webhooks.');
  return w;
}

export type KeyState = { key?: string; name?: string; error?: string };

export async function createKey(_prev: KeyState, formData: FormData): Promise<KeyState> {
  const w = await admin();
  const name = String(formData.get('name') ?? '').trim().slice(0, 60);
  if (!name) return { error: 'Give the key a name, such as the system that will use it.' };
  if (await db.apiKey.count({ where: { accountId: w.accountId, revokedAt: null } }) >= 10) return { error: 'You have 10 active keys. Revoke one you no longer use first.' };
  const key = await createApiKey(w.accountId, name, w.email);
  await logActivity(w.accountId, w.email, 'api_key_created', { name });
  revalidatePath(PATH);
  return { key, name };
}

export async function revokeKey(formData: FormData) {
  const w = await admin();
  const row = await db.apiKey.findFirst({ where: { id: String(formData.get('id')), accountId: w.accountId, revokedAt: null } });
  if (!row) return;
  await db.apiKey.update({ where: { id: row.id }, data: { revokedAt: new Date() } });
  await logActivity(w.accountId, w.email, 'api_key_revoked', { name: row.name });
  revalidatePath(PATH);
}

export type HookState = { error?: string; saved?: boolean };

export async function saveWebhook(_prev: HookState, formData: FormData): Promise<HookState> {
  const w = await admin();
  const url = String(formData.get('url') ?? '').trim();
  const allowed = new Set<string>(WEBHOOK_EVENTS.map((e) => e.value));
  const events = formData.getAll('events').map(String).filter((e) => allowed.has(e));
  if (!events.length) return { error: 'Pick at least one event.' };
  const problem = await checkWebhookUrl(url);
  if (problem) return { error: problem };
  if (await db.tenantWebhook.count({ where: { accountId: w.accountId } }) >= 10) return { error: 'You can have up to 10 webhooks.' };
  await db.tenantWebhook.create({ data: { accountId: w.accountId, url, events, secret: `whsec_${crypto.randomBytes(24).toString('base64url')}` } });
  await logActivity(w.accountId, w.email, 'webhook_saved', { url });
  revalidatePath(PATH);
  return { saved: true };
}

async function ownHook(id: string, accountId: string) {
  return db.tenantWebhook.findFirst({ where: { id, accountId } });
}

export async function toggleWebhook(formData: FormData) {
  const w = await admin();
  const hook = await ownHook(String(formData.get('id')), w.accountId);
  if (!hook) return;
  await db.tenantWebhook.update({ where: { id: hook.id }, data: { active: !hook.active } });
  revalidatePath(PATH);
}

export async function deleteWebhook(formData: FormData) {
  const w = await admin();
  const hook = await ownHook(String(formData.get('id')), w.accountId);
  if (!hook) return;
  await db.tenantWebhook.delete({ where: { id: hook.id } });
  await logActivity(w.accountId, w.email, 'webhook_deleted', { url: hook.url });
  revalidatePath(PATH);
}

/** Sends a sample event straight away, so people can check their endpoint and signature code. */
export async function sendTest(formData: FormData) {
  const w = await admin();
  const hook = await ownHook(String(formData.get('id')), w.accountId);
  if (!hook) return;
  const delivery = await db.webhookDelivery.create({
    data: { webhookId: hook.id, event: 'test', payload: { message: 'A test from VoiceHub. Your endpoint received it.', workspace: w.accountName } },
  });
  await attemptDelivery(delivery.id);
  // a test is sent once; it never joins the retry queue
  await db.webhookDelivery.updateMany({ where: { id: delivery.id, status: 'PENDING' }, data: { status: 'FAILED', nextAttemptAt: null } });
  revalidatePath(PATH);
}

export async function retryDelivery(formData: FormData) {
  const w = await admin();
  const delivery = await db.webhookDelivery.findFirst({ where: { id: String(formData.get('id')), webhook: { accountId: w.accountId } } });
  if (!delivery || delivery.status === 'DELIVERED') return;
  await db.webhookDelivery.update({ where: { id: delivery.id }, data: { status: 'PENDING', attempts: 0 } });
  await attemptDelivery(delivery.id);
  revalidatePath(PATH);
}
