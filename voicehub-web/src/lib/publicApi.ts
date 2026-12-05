import { NextRequest, NextResponse } from 'next/server';
import { db } from './db';
import { authenticateApiKey } from './apiKeys';
import { emitEvent } from './webhooks';

/** Shapes returned by the public API: stable field names, no internal columns. */
const shape = {
  conversations: (c: any) => ({
    id: c.id, channel: c.channel.toLowerCase(), contact: c.externalContactId, status: c.status.toLowerCase(),
    agent_id: c.agentId, handover_reason: c.handoffReason, assigned_to: c.assignedTo?.email ?? null,
    messages: ((c.turns as any[]) ?? []).map((t) => ({ from: t.role === 'user' ? 'customer' : t.role === 'staff' ? 'team' : 'agent', text: t.text, at: t.t ? new Date(t.t).toISOString() : null })),
    summary: c.summary ?? null, created_at: c.createdAt, updated_at: c.updatedAt,
  }),
  calls: (c: any) => ({
    id: c.id, call_sid: c.callSid, agent_id: c.agentId, from: c.fromNumber, to: c.toNumber, duration_minutes: c.durationMin,
    escalated: c.escalated, cost_zar: (c.costBreakdown as any)?.total_cost_zar ?? null, summary: c.summary ?? null,
    has_recording: Boolean(c.recordingSid), created_at: c.createdAt,
  }),
  tickets: (t: any) => ({
    id: t.id, subject: t.subject, description: t.description, name: t.name, phone: t.phone, priority: t.priority.toLowerCase(),
    status: t.status.toLowerCase(), conversation_id: t.conversationId, call_sid: t.callSid, created_at: t.createdAt, updated_at: t.updatedAt,
  }),
  leads: (l: any) => ({ id: l.id, name: l.name, phone: l.phone, stage: l.stage, notes: l.notes, call_id: l.callId, created_at: l.createdAt, updated_at: l.updatedAt }),
};
export type Resource = keyof typeof shape;
export const RESOURCES = Object.keys(shape) as Resource[];

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** GET /api/v1/{resource}?limit=50&before=<id>: newest first, paged with the last id. */
export async function listResource(req: NextRequest, resource: Resource) {
  const auth = await authenticateApiKey(req);
  if ('error' in auth) return fail(auth.status, auth.error);
  const limit = Math.min(100, Math.max(1, Number(req.nextUrl.searchParams.get('limit')) || 50));
  const before = req.nextUrl.searchParams.get('before');
  const where = { accountId: auth.accountId, isSample: false };
  const page = { take: limit + 1, orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }], ...(before ? { cursor: { id: before }, skip: 1 } : {}) };
  let rows: any[];
  try {
    rows = resource === 'conversations' ? await db.conversation.findMany({ where, ...page, include: { assignedTo: { select: { email: true } } } })
      : resource === 'calls' ? await db.call.findMany({ where, ...page })
      : resource === 'tickets' ? await db.supportTicket.findMany({ where, ...page })
      : await db.lead.findMany({ where, ...page });
  } catch {
    return fail(400, 'That `before` id isn’t one of yours.');
  }
  // a cursor from another workspace can't leak rows: every query is scoped by accountId
  const more = rows.length > limit;
  const toJson = shape[resource] as (row: any) => { id: string };
  const data = rows.slice(0, limit).map(toJson);
  return NextResponse.json({ data, next_before: more ? data[data.length - 1].id : null });
}

const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** POST /api/v1/tickets and /api/v1/leads: create one, and fire the matching webhook. */
export async function createResource(req: NextRequest, resource: Resource) {
  const auth = await authenticateApiKey(req);
  if ('error' in auth) return fail(auth.status, auth.error);
  if (resource !== 'tickets' && resource !== 'leads') return fail(405, `${resource} can only be read.`);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return fail(400, 'Send a JSON body.'); }
  if (resource === 'tickets') {
    const subject = text(body.subject, 200);
    if (!subject) return fail(422, '`subject` is required.');
    const priority = String(body.priority ?? 'normal').toUpperCase();
    if (!['LOW', 'NORMAL', 'HIGH', 'URGENT'].includes(priority)) return fail(422, '`priority` is low, normal, high or urgent.');
    const ticket = await db.supportTicket.create({
      data: { accountId: auth.accountId, subject, description: text(body.description, 5000), name: text(body.name, 120), phone: text(body.phone, 40), priority: priority as any },
    });
    await emitEvent(auth.accountId, 'ticket.created', { ticket_id: ticket.id, subject, source: 'api' });
    return NextResponse.json({ data: shape.tickets(ticket) }, { status: 201 });
  }
  const name = text(body.name, 120), phone = text(body.phone, 40);
  if (!name && !phone) return fail(422, 'Send at least `name` or `phone`.');
  const stage = text(body.stage, 20) ?? 'new';
  if (!['new', 'contacted', 'qualified', 'won', 'lost'].includes(stage)) return fail(422, '`stage` is new, contacted, qualified, won or lost.');
  const lead = await db.lead.create({ data: { accountId: auth.accountId, name, phone, stage, notes: text(body.notes, 5000) } });
  await emitEvent(auth.accountId, 'lead.created', { lead_id: lead.id, name, phone, source: 'api' });
  return NextResponse.json({ data: shape.leads(lead) }, { status: 201 });
}
