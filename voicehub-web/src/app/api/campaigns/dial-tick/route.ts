import { NextRequest, NextResponse } from 'next/server';
import { runHousekeeping } from '@/lib/housekeeping';
import { db } from '@/lib/db';
import { placeOutboundCall } from '@/lib/twilioOutbound';
import { isConfigured } from '@/lib/integrations';
import { featureAllowed } from '@/lib/plan';
import { fillTemplate, isCallingDay, leadVars } from '@/lib/campaigns';

const STALE_CALLING_MS = 3 * 60 * 1000; // a call stuck "CALLING" this long with no webhook update is treated as abandoned

/**
 * Hit every 5 minutes by the GitHub Actions schedule in
 * .github/workflows/dial-tick.yml (Vercel Hobby crons only run daily).
 * Each tick: for every RUNNING campaign inside its calling-hours window,
 * top up in-flight calls to `maxConcurrentCalls` by dialing the next batch
 * of eligible leads, skipping anything on the account's Do Not Contact list.
 */
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  // An unset CRON_SECRET must not turn into the accepted token "Bearer undefined".
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // The same 5-minute job also runs waiting-customer alerts and webhook retries.
  const housekeeping = await runHousekeeping().catch((err) => {
    console.error('[dial-tick] housekeeping failed:', err);
    return null;
  });

  // Without Twilio or the runtime every dial would fail and burn the lead's attempts; wait instead.
  if (!isConfigured('twilio') || !isConfigured('runtime')) {
    return NextResponse.json({ ok: true, housekeeping, skipped: 'Twilio or the voice runtime is not configured yet' });
  }

  // inbound promotions past their end date are finished; the number goes back to its own agent
  await db.campaign.updateMany({ where: { type: 'INBOUND', status: 'RUNNING', endsAt: { lte: new Date() } }, data: { status: 'COMPLETED' } });

  const campaigns = await db.campaign.findMany({
    where: { status: 'RUNNING', type: 'OUTBOUND' },
    include: { callerNumber: true },
  });

  const results: any[] = [];

  for (const campaign of campaigns) {
    if (!(await featureAllowed(campaign.accountId, 'campaigns'))) {
      results.push({ campaignId: campaign.id, skipped: 'plan does not include campaigns' });
      continue;
    }
    if (!isCallingDay(campaign.callDays) || !isWithinCallWindow(campaign.callWindowStart, campaign.callWindowEnd)) {
      results.push({ campaignId: campaign.id, skipped: 'outside calling hours' });
      continue;
    }

    // Reset leads stuck "CALLING" with no recent update — the call was
    // presumably answered/dropped without a status webhook ever landing.
    await db.campaignLead.updateMany({
      where: {
        campaignId: campaign.id,
        status: 'CALLING',
        lastAttemptAt: { lt: new Date(Date.now() - STALE_CALLING_MS) },
      },
      data: { status: 'NO_ANSWER' },
    });

    const inFlight = await db.campaignLead.count({ where: { campaignId: campaign.id, status: 'CALLING' } });
    const availableSlots = campaign.maxConcurrentCalls - inFlight;
    if (availableSlots <= 0) {
      results.push({ campaignId: campaign.id, skipped: 'at concurrency limit', inFlight });
      continue;
    }

    const doNotContactList = await db.doNotContact.findMany({
      where: { accountId: campaign.accountId },
      select: { phone: true },
    });
    const dncPhones = new Set(doNotContactList.map((d) => d.phone));

    const candidates = await db.campaignLead.findMany({
      where: {
        campaignId: campaign.id,
        OR: [
          { status: 'PENDING' },
          {
            status: 'NO_ANSWER',
            attempts: { lt: campaign.maxAttempts },
            lastAttemptAt: { lt: new Date(Date.now() - campaign.retryHours * 60 * 60 * 1000) },
          },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: availableSlots * 2, // pull extra since some may be filtered out by DNC
    });

    const toDial = candidates.filter((c) => !dncPhones.has(c.phone)).slice(0, availableSlots);

    // nobody left to call or retry and nothing in flight: the campaign is done
    if (!candidates.length && !inFlight) {
      const retryLater = await db.campaignLead.count({ where: { campaignId: campaign.id, status: 'NO_ANSWER', attempts: { lt: campaign.maxAttempts } } });
      if (!retryLater) {
        await db.campaign.update({ where: { id: campaign.id }, data: { status: 'COMPLETED' } });
        results.push({ campaignId: campaign.id, completed: true });
        continue;
      }
    }

    // Anything left over that IS on the DNC list gets marked so it stops
    // showing as biddable in the leads table instead of silently skipping forever.
    const dncMatches = candidates.filter((c) => dncPhones.has(c.phone));
    if (dncMatches.length) {
      await db.campaignLead.updateMany({
        where: { id: { in: dncMatches.map((c) => c.id) } },
        data: { status: 'DO_NOT_CONTACT' },
      });
    }

    let dialed = 0;
    for (const lead of toDial) {
      await db.campaignLead.update({
        where: { id: lead.id },
        data: { status: 'CALLING', attempts: lead.attempts + 1, lastAttemptAt: new Date() },
      });

      try {
        const callSid = await placeOutboundCall({
          toNumber: lead.phone,
          fromNumber: campaign.callerNumber.e164,
          campaignLeadId: lead.id,
          agentId: campaign.agentId,
          voicemailMessage: campaign.voicemailMessage?.trim() ? fillTemplate(campaign.voicemailMessage, leadVars(lead)) : null,
        });
        await db.campaignLead.update({ where: { id: lead.id }, data: { callSid } });
        dialed++;
      } catch (err) {
        await db.campaignLead.update({ where: { id: lead.id }, data: { status: 'FAILED' } });
      }
    }

    results.push({ campaignId: campaign.id, dialed, inFlight: inFlight + dialed });
  }

  return NextResponse.json({ ok: true, housekeeping, results });
}

/** Calling-hours check in Africa/Johannesburg — this platform targets the SA market exclusively for now. */
function isWithinCallWindow(startHHMM: string, endHHMM: string): boolean {
  const nowInJhb = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Johannesburg',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date()); // "HH:MM"

  return nowInJhb >= startHHMM && nowInJhb <= endHHMM;
}
