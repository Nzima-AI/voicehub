import { db } from './db';

/** The retention periods a workspace can pick, in days. */
export const RETENTION_CHOICES = [30, 90, 180, 365, 730] as const;

/** Digits only, with a South African local 0 turned into 27, so "082 555 0199", "+27825550199" and a wa_id all match. */
export function normaliseContact(value: string) {
  const digits = value.replace(/\D/g, '');
  return digits.length === 10 && digits.startsWith('0') ? `27${digits.slice(1)}` : digits;
}

/** Deletes a recording at Twilio. False if Twilio isn't connected or refused. */
export async function deleteTwilioRecording(recordingSid: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) return false;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Recordings/${encodeURIComponent(recordingSid)}.json`, {
    method: 'DELETE', headers: { Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}` },
  }).catch(() => null);
  return Boolean(res && (res.ok || res.status === 404));
}

/** Everything a workspace holds about one phone number, WhatsApp number or email address. */
export async function findCustomerRecords(accountId: string, contact: string) {
  const email = contact.trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const conversations = await db.conversation.findMany({ where: { accountId, channel: 'EMAIL', externalContactId: email } });
    return { contact: email, conversations, calls: [] as Awaited<ReturnType<typeof db.call.findMany<{ include: { transcript: true } }>>>, leads: [] as Awaited<ReturnType<typeof db.lead.findMany>>, tickets: [] as Awaited<ReturnType<typeof db.supportTicket.findMany>> };
  }
  const key = normaliseContact(contact);
  if (key.length < 6) return null;
  const tail = key.slice(-9);
  const match = (v: string | null | undefined) => Boolean(v) && normaliseContact(v!) === key;
  const [conversations, calls, leads, tickets] = await Promise.all([
    db.conversation.findMany({ where: { accountId, externalContactId: { contains: tail } } }),
    db.call.findMany({ where: { accountId, OR: [{ fromNumber: { contains: tail } }, { toNumber: { contains: tail } }] }, include: { transcript: true } }),
    db.lead.findMany({ where: { accountId, phone: { contains: tail } } }),
    db.supportTicket.findMany({ where: { accountId, phone: { contains: tail } } }),
  ]);
  return {
    contact: key,
    conversations: conversations.filter((c) => match(c.externalContactId)),
    calls: calls.filter((c) => match(c.fromNumber) || match(c.toNumber)),
    leads: leads.filter((l) => match(l.phone)),
    tickets: tickets.filter((t) => match(t.phone)),
  };
}

/** The scheduled part of retention: drops calls and finished conversations older than the workspace's limit. */
export async function applyRetention() {
  const accounts = await db.account.findMany({ where: { retentionDays: { not: null } }, select: { id: true, retentionDays: true } });
  let removed = 0;
  for (const a of accounts) {
    const before = new Date(Date.now() - a.retentionDays! * 86_400_000);
    const calls = await db.call.findMany({ where: { accountId: a.id, createdAt: { lt: before } }, select: { id: true, recordingSid: true }, take: 500 });
    for (const c of calls) if (c.recordingSid) await deleteTwilioRecording(c.recordingSid);
    if (calls.length) {
      await db.lead.updateMany({ where: { callId: { in: calls.map((c) => c.id) } }, data: { callId: null } });
      removed += (await db.call.deleteMany({ where: { id: { in: calls.map((c) => c.id) } } })).count;
    }
    // a thread still waiting for a person is never removed under someone's feet
    removed += (await db.conversation.deleteMany({ where: { accountId: a.id, updatedAt: { lt: before }, status: { not: 'HUMAN' } } })).count;
  }
  return removed;
}
