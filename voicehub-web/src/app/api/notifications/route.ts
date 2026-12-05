import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

async function who() {
  const session = await getServerSession(authOptions);
  const userId = (session as any)?.userId as string | undefined;
  const accountId = (session as any)?.activeAccountId as string | undefined;
  return userId && accountId ? { userId, accountId } : null;
}

/** The signed-in person's latest notifications in the current workspace, and how many are unread. */
export async function GET() {
  const me = await who();
  if (!me) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  const where = { accountId: me.accountId, userId: me.userId };
  const [items, unread] = await Promise.all([
    db.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: 20 }),
    db.notification.count({ where: { ...where, readAt: null } }),
  ]);
  return NextResponse.json({ unread, items: items.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, href: n.href, read: !!n.readAt, at: n.createdAt })) });
}

/** Marks one notification (`{ id }`) or all of them (`{ all: true }`) as read. */
export async function POST(req: NextRequest) {
  const me = await who();
  if (!me) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  await db.notification.updateMany({
    where: { accountId: me.accountId, userId: me.userId, readAt: null, ...(body.all ? {} : { id: String(body.id ?? '') }) },
    data: { readAt: new Date() },
  });
  return NextResponse.json({ ok: true });
}
