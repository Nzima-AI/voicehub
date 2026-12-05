'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { logActivity } from '@/lib/activity';
import { saveConnection, updateConnectionConfig, type ConnectionKind } from '@/lib/connections';
import { shopifyRequest, wooRequest } from '@/lib/stores';
import { checkWebhookUrl } from '@/lib/apiKeys';

export interface ConnectResult { ok?: string; error?: string }
const PATH = '/dashboard/settings/integrations';

async function admin() {
  const w = await getWorkspace();
  if (!w.can('ADMIN')) throw new Error('Only an owner or admin can connect other systems.');
  return w;
}

export async function connectShopify(_: ConnectResult, form: FormData): Promise<ConnectResult> {
  const w = await admin();
  const raw = String(form.get('shop') ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const shop = raw.endsWith('.myshopify.com') ? raw : `${raw}.myshopify.com`;
  const token = String(form.get('token') ?? '').trim();
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop)) return { error: 'Use your shop’s myshopify.com address, for example rosebank-homeware.myshopify.com.' };
  if (!token.startsWith('shpat_')) return { error: 'Paste the Admin API access token. It starts with shpat_.' };
  try {
    const data = await shopifyRequest(shop, token, '{ shop { name } }');
    await saveConnection(w.accountId, 'shopify', data.shop.name ?? shop, { shop }, { token }, w.email);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    return { error: /404/.test(msg) ? `There’s no Shopify shop at ${shop}. Check the address.` : /40[13]/.test(msg) ? 'Shopify didn’t accept that token. Copy the Admin API access token again and check the app has the read_orders scope.' : 'Shopify couldn’t be reached. Try again in a minute.' };
  }
  await db.connection.deleteMany({ where: { accountId: w.accountId, kind: 'woocommerce' } }); // one shop at a time
  await logActivity(w.accountId, w.email, 'connection_added', { kind: 'shopify' });
  revalidatePath(PATH);
  return { ok: 'Shopify is connected.' };
}

export async function connectWoo(_: ConnectResult, form: FormData): Promise<ConnectResult> {
  const w = await admin();
  const url = String(form.get('url') ?? '').trim().replace(/\/$/, '');
  const key = String(form.get('key') ?? '').trim();
  const secret = String(form.get('secret') ?? '').trim();
  const problem = await checkWebhookUrl(url);
  if (problem) return { error: problem };
  if (!key.startsWith('ck_') || !secret.startsWith('cs_')) return { error: 'Paste the consumer key (ck_…) and consumer secret (cs_…).' };
  try {
    await wooRequest(url, key, secret, '/orders?per_page=1');
    await saveConnection(w.accountId, 'woocommerce', new URL(url).hostname, { url }, { key, secret }, w.email);
  } catch (err) {
    return { error: `WooCommerce didn’t accept that: ${err instanceof Error ? err.message : 'unknown error'}. The key needs Read access.` };
  }
  await db.connection.deleteMany({ where: { accountId: w.accountId, kind: 'shopify' } });
  await logActivity(w.accountId, w.email, 'connection_added', { kind: 'woocommerce' });
  revalidatePath(PATH);
  return { ok: 'WooCommerce is connected.' };
}

export async function disconnect(form: FormData) {
  const w = await admin();
  const kind = String(form.get('kind')) as ConnectionKind;
  await db.connection.deleteMany({ where: { accountId: w.accountId, kind } });
  await logActivity(w.accountId, w.email, 'connection_removed', { kind });
  revalidatePath(PATH);
}

export async function saveCalendarSettings(form: FormData) {
  const w = await admin();
  const minutes = Number(form.get('minutes'));
  const start = String(form.get('start') ?? ''), end = String(form.get('end') ?? '');
  const days = form.getAll('days').map(String).filter((d) => /^[1-7]$/.test(d));
  if (![15, 30, 45, 60, 90].includes(minutes) || !/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end) || start >= end || !days.length) return;
  const row = await db.connection.findUnique({ where: { accountId_kind: { accountId: w.accountId, kind: 'google_calendar' } } });
  if (!row) return;
  await updateConnectionConfig(w.accountId, 'google_calendar', { ...(row.config as object), minutes, start, end, days: days.join(',') });
  revalidatePath(PATH);
}
