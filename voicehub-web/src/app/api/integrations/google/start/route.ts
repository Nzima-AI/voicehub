import { NextResponse } from 'next/server';
import { getWorkspace } from '@/lib/workspace';
import { isConfigured } from '@/lib/integrations';
import { appUrl, createOAuthState } from '@/lib/signedLinks';
import { googleAuthUrl } from '@/lib/googleCalendar';

export const dynamic = 'force-dynamic';

/** Sends an owner or admin to Google to allow calendar access for this workspace. */
export async function GET() {
  const ws = await getWorkspace();
  const back = (status: string) => NextResponse.redirect(`${appUrl()}/dashboard/settings/integrations?google=${status}`);
  if (!ws.can('ADMIN')) return back('not_allowed');
  if (!isConfigured('google')) return back('not_configured');
  return NextResponse.redirect(googleAuthUrl(createOAuthState(ws.accountId, ws.userId)));
}
