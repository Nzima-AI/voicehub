import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Uptime checks: is the app up, and can it reach the database? No secrets, no data. */
export async function GET() {
  const started = Date.now();
  let database = false;
  try {
    await db.$queryRaw`SELECT 1`;
    database = true;
  } catch {
    database = false;
  }
  return NextResponse.json(
    { ok: database, database, latencyMs: Date.now() - started, version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local' },
    { status: database ? 200 : 503, headers: { 'Cache-Control': 'no-store' } }
  );
}
