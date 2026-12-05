import crypto from 'crypto';
import { db } from './db';
import { sendEmail } from './email';

/**
 * The shared email inbox. Each workspace gets a private address,
 * inbox-<key>@INBOUND_EMAIL_DOMAIN (a domain receiving through Resend);
 * businesses forward their support address to it. Every sender becomes an
 * email conversation in the normal inbox, and replies go out threaded.
 */
export const inboxAddress = (key: string) => `inbox-${key}@${process.env.INBOUND_EMAIL_DOMAIN}`;
export const newInboxKey = () => crypto.randomBytes(6).toString('hex');

/** The workspace an incoming message is for, from any of its recipient addresses. */
export async function accountForRecipients(addresses: string[]) {
  const domain = (process.env.INBOUND_EMAIL_DOMAIN ?? '').toLowerCase();
  for (const raw of addresses) {
    const match = raw.toLowerCase().match(/inbox-([a-f0-9]{12})@([^>\s]+)/);
    if (match && match[2] === domain) {
      const account = await db.account.findUnique({ where: { inboundEmailKey: match[1] } });
      if (account) return account;
    }
  }
  return null;
}

/** Resend signs webhooks the Svix way: HMAC-SHA256 over "id.timestamp.body", base64, with the secret's base64 part. */
export function verifyResendWebhook(rawBody: string, headers: Headers, secret: string) {
  const id = headers.get('svix-id'), timestamp = headers.get('svix-timestamp'), signatures = headers.get('svix-signature');
  if (!id || !timestamp || !signatures) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 5 * 60) return false; // replay window
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const expected = crypto.createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest('base64');
  return signatures.split(' ').some((part) => {
    const [, sig] = part.split(',');
    return Boolean(sig) && sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  });
}

export interface ReceivedEmail { text: string | null; html: string | null; subject: string | null; headers: Record<string, string>; message_id: string | null; from: string }

export async function fetchReceivedEmail(id: string): Promise<ReceivedEmail> {
  const res = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status} for received email`);
  return res.json();
}

/** The new part of a message: drops quoted history and signatures' usual separators. */
export function newestPart(text: string) {
  const lines = text.replace(/\r/g, '').split('\n');
  const out: string[] = [];
  for (const line of lines) {
    if (/^On .+wrote:\s*$/.test(line) || /^-{2,}\s*Original Message/i.test(line) || /^From: .+/.test(line) && out.length > 0 || line.trim() === '--') break;
    if (line.startsWith('>')) continue;
    out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export const htmlToText = (html: string) =>
  html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"');

/** Out-of-office replies, bounces and bulk mail aren't conversations, and answering them could loop. */
export function isAutomated(from: string, headers: Record<string, string>) {
  const h = Object.fromEntries(Object.entries(headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v).toLowerCase()]));
  return /mailer-daemon|postmaster|no-?reply/i.test(from)
    || (h['auto-submitted'] && h['auto-submitted'] !== 'no')
    || /bulk|junk|list|auto_reply/.test(h['precedence'] ?? '')
    || Boolean(h['x-autoreply'] || h['x-autorespond'] || h['list-unsubscribe']);
}

/** Sends a reply into the customer's thread, from the platform address with the inbox as reply-to. */
export async function sendThreadReply(conversation: { externalContactId: string; emailSubject: string | null; emailMessageIds: string[] }, inboxKey: string, text: string) {
  const subject = conversation.emailSubject ? (/^re:/i.test(conversation.emailSubject) ? conversation.emailSubject : `Re: ${conversation.emailSubject}`) : 'Your message';
  const ids = conversation.emailMessageIds.slice(-10);
  return sendEmail({
    to: conversation.externalContactId, subject, text, replyTo: inboxAddress(inboxKey),
    headers: ids.length ? { 'In-Reply-To': ids[ids.length - 1], References: ids.join(' ') } : undefined,
  });
}
