import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { ACTIVITY_LABELS, logActivity } from '@/lib/activity';

export const dynamic = 'force-dynamic';

const cell = (v: unknown) => {
  const text = v === null || v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v);
  // quote every cell; a leading = + - @ is neutralised so spreadsheets don't run it as a formula
  return `"${(/^[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

/** The workspace's activity log as CSV, for audits. Admins only. */
export async function GET() {
  const ws = await getWorkspace().catch(() => null);
  if (!ws?.can('ADMIN')) return NextResponse.json({ error: 'Only an owner or admin can download the activity log.' }, { status: 403 });
  const rows = await db.auditLog.findMany({ where: { accountId: ws.accountId }, orderBy: { createdAt: 'desc' }, take: 50_000 });
  const lines = [
    ['When (UTC)', 'Who', 'Action', 'What happened', 'Details'].map(cell).join(','),
    ...rows.map((r) => [r.createdAt.toISOString(), r.actorEmail ?? 'VoiceHub', r.action, ACTIVITY_LABELS[r.action] ?? r.action, r.metadata].map(cell).join(',')),
  ];
  await logActivity(ws.accountId, ws.email, 'audit_exported', { rows: rows.length });
  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse('﻿' + lines.join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="voicehub-activity-${day}.csv"`, 'Cache-Control': 'no-store' },
  });
}
