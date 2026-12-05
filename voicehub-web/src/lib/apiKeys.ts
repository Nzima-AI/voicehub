import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import { NextRequest } from 'next/server';
import { db } from './db';
import { checkRateLimit } from './rateLimit';

const hashKey = (key: string) => crypto.createHash('sha256').update(key).digest('hex');

/** A new key: the full value is returned once and only its hash is stored. */
export async function createApiKey(accountId: string, name: string, createdBy: string | null) {
  const key = `vh_live_${crypto.randomBytes(24).toString('base64url')}`;
  await db.apiKey.create({ data: { accountId, name, prefix: key.slice(0, 12), hash: hashKey(key), createdBy } });
  return key;
}

/**
 * Resolves `Authorization: Bearer vh_live_…` to its workspace, or explains
 * why not. Each key gets 120 requests a minute.
 */
export async function authenticateApiKey(req: NextRequest): Promise<{ accountId: string } | { error: string; status: number }> {
  const key = req.headers.get('authorization')?.match(/^Bearer\s+(vh_live_[\w-]+)$/)?.[1];
  if (!key) return { error: 'Send your API key as: Authorization: Bearer vh_live_…', status: 401 };
  const row = await db.apiKey.findUnique({ where: { hash: hashKey(key) } });
  if (!row || row.revokedAt) return { error: 'This API key is not valid or has been revoked.', status: 401 };
  const rate = await checkRateLimit(`api_key:${row.id}`, { limit: 120, windowMs: 60_000 });
  if (!rate.allowed) return { error: 'Too many requests. The limit is 120 a minute per key.', status: 429 };
  // lastUsedAt is a hint, so it's written at most once a minute
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    await db.apiKey.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  }
  return { accountId: row.accountId };
}

const PRIVATE_V4 = [/^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./, /^0\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./];
const isPrivate = (ip: string): boolean => net.isIPv6(ip)
  ? ip === '::1' || ip === '::' || /^f[cd]/i.test(ip) || /^fe80/i.test(ip) || (ip.startsWith('::ffff:') && isPrivate(ip.slice(7)))
  : PRIVATE_V4.some((r) => r.test(ip));

/** Webhook endpoints must be public https addresses, so a workspace can't aim deliveries at our own network. */
export async function checkWebhookUrl(raw: string): Promise<string | null> {
  let url: URL;
  try { url = new URL(raw); } catch { return 'That isn’t a full web address.'; }
  if (url.protocol !== 'https:') return 'Use an https:// address.';
  if (url.username || url.password) return 'Leave the username and password out of the address.';
  try {
    const addresses = net.isIP(url.hostname) ? [url.hostname] : (await dns.lookup(url.hostname, { all: true })).map((a) => a.address);
    if (!addresses.length || addresses.some(isPrivate)) return 'That address points to a private network.';
  } catch {
    return 'We couldn’t find that address. Check the spelling.';
  }
  return null;
}
