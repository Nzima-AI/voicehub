import { NextRequest, NextResponse } from 'next/server';
import { runHousekeeping } from '@/lib/housekeeping';

export const dynamic = 'force-dynamic';

/** Runs the housekeeping on demand; the scheduled job reaches it through /api/campaigns/dial-tick. */
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ ok: true, ...(await runHousekeeping()) });
}
