import { NextRequest, NextResponse } from 'next/server';
import { getWorkspace } from '@/lib/workspace';
import { findCustomerRecords } from '@/lib/privacy';
import { logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

/** A POPIA access request: everything held about one contact, as a JSON download. Admins only. */
export async function GET(req: NextRequest) {
  const ws = await getWorkspace().catch(() => null);
  if (!ws?.can('ADMIN')) return NextResponse.json({ error: 'Only an owner or admin can export customer data.' }, { status: 403 });
  const records = await findCustomerRecords(ws.accountId, req.nextUrl.searchParams.get('contact') ?? '');
  if (!records) return NextResponse.json({ error: 'Enter a full phone number or WhatsApp number.' }, { status: 400 });

  const body = {
    exported_at: new Date().toISOString(),
    workspace: ws.accountName,
    contact: records.contact,
    conversations: records.conversations.map((c) => ({ id: c.id, channel: c.channel, status: c.status, started: c.createdAt, messages: c.turns, summary: c.summary })),
    calls: records.calls.map((c) => ({ id: c.id, from: c.fromNumber, to: c.toNumber, at: c.createdAt, duration_minutes: c.durationMin, transcript: c.transcript?.turns ?? [], summary: c.summary, recorded: Boolean(c.recordingSid) })),
    leads: records.leads.map((l) => ({ id: l.id, name: l.name, phone: l.phone, stage: l.stage, notes: l.notes, created: l.createdAt })),
    tickets: records.tickets.map((t) => ({ id: t.id, subject: t.subject, description: t.description, name: t.name, phone: t.phone, status: t.status, created: t.createdAt })),
  };
  await logActivity(ws.accountId, ws.email, 'customer_data_exported', { contact: records.contact });
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="voicehub-customer-${records.contact}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
