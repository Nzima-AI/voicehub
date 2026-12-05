import { NextRequest, NextResponse } from 'next/server';
import { getWorkspace } from '@/lib/workspace';
import { appUrl, readOAuthState } from '@/lib/signedLinks';
import { saveConnection } from '@/lib/connections';
import { logActivity } from '@/lib/activity';
import { DEFAULT_CALENDAR_CONFIG, emailFromIdToken, exchangeGoogleCode } from '@/lib/googleCalendar';

export const dynamic = 'force-dynamic';

/** Google sends the person back here; the state must match the signed-in admin who started it. */
export async function GET(req: NextRequest) {
  const back = (status: string) => NextResponse.redirect(`${appUrl()}/dashboard/settings/integrations?google=${status}`);
  const state = readOAuthState(req.nextUrl.searchParams.get('state') ?? '');
  const code = req.nextUrl.searchParams.get('code');
  if (!state || !code) return back(req.nextUrl.searchParams.get('error') === 'access_denied' ? 'denied' : 'failed');
  const ws = await getWorkspace();
  if (ws.userId !== state.userId || ws.accountId !== state.accountId || !ws.can('ADMIN')) return back('failed');
  try {
    const tokens = await exchangeGoogleCode(code);
    if (!tokens.refresh_token) return back('failed');
    const email = emailFromIdToken(tokens.id_token) ?? 'Google Calendar';
    await saveConnection(ws.accountId, 'google_calendar', email, { ...DEFAULT_CALENDAR_CONFIG }, { refresh_token: tokens.refresh_token }, ws.email);
    await logActivity(ws.accountId, ws.email, 'connection_added', { kind: 'google_calendar' });
    return back('connected');
  } catch (err) {
    console.error('[google] connect failed:', err);
    return back('failed');
  }
}
