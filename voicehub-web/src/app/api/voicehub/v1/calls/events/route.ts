import { NextRequest, NextResponse } from 'next/server';
import { waitUntil } from '@vercel/functions';
import { summariseCall } from '@/lib/summaries';
import { db } from '@/lib/db';
import { verifyRuntimeSignature } from '@/lib/hmac';
import { executeAgentTool } from '@/lib/toolDispatch';
import { emitEvent } from '@/lib/webhooks';
import { checkUsageWarning } from '@/lib/plan';
import { chargeCall } from '@/lib/credit';
import { classifyCampaignCall } from '@/lib/campaigns';

/**
 * POST /api/voicehub/v1/calls/events
 *
 * Single inbound webhook from voicehub-runtime for every event in a call's
 * life: tool_call (business logic dispatch — the response body here IS the
 * tool's return value, fed straight back into the LLM), escalation_screen_pop
 * (CRM lead write), status_callback, and call_ended (final transcript + cost).
 *
 * HMAC-verified against the raw body — see src/lib/hmac.ts. Reject anything
 * unsigned or mis-signed before touching the DB.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get('x-voicehub-signature');

  if (!verifyRuntimeSignature(rawBody, signature)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 403 });
  }

  const event = JSON.parse(rawBody);

  switch (event.type) {
    case 'tool_call':
      return NextResponse.json(await handleToolCall(event));
    case 'escalation_screen_pop':
      await handleEscalation(event);
      return NextResponse.json({ ok: true });
    case 'status_callback':
      await handleStatusCallback(event);
      return NextResponse.json({ ok: true });
    case 'call_ended':
      await handleCallEnded(event);
      return NextResponse.json({ ok: true });
    default:
      return NextResponse.json({ ok: true, note: `Unhandled event type: ${event.type}` });
  }
}

/**
 * Business-logic dispatch for agent tool calls — delegates to the shared
 * executeAgentTool (src/lib/toolDispatch.ts) so voice calls and the text
 * channels (WhatsApp/webchat) run tenant-configured tools identically.
 */
async function handleToolCall(event: any) {
  const { tool, arguments: args, account_id, agent_id, call_sid } = event;
  return executeAgentTool({ agentId: agent_id, toolName: tool, args, accountId: account_id, callSid: call_sid });
}

async function handleEscalation(event: any) {
  const { account_id, call_sid, summary } = event;

  await db.auditLog.create({
    data: { accountId: account_id, action: 'call_escalated', metadata: { call_sid, summary } },
  });

  const existingCall = await db.call.findUnique({ where: { callSid: call_sid } });
  await db.lead.upsert({
    where: { callId: existingCall?.id ?? '__none__' },
    create: {
      accountId: account_id,
      notes: summary,
      stage: 'contacted',
      callId: existingCall?.id ?? null,
    },
    update: { notes: summary, stage: 'contacted' },
  });
}

async function handleStatusCallback(event: any) {
  await db.call.upsert({
    where: { callSid: event.call_sid },
    create: {
      callSid: event.call_sid,
      accountId: event.account_id ?? 'unknown',
      agentId: event.agent_id ?? 'unknown',
      durationMin: event.call_duration ? Number(event.call_duration) / 60 : null,
    },
    update: {
      durationMin: event.call_duration ? Number(event.call_duration) / 60 : undefined,
    },
  }).catch(() => {
    // account_id/agent_id may not be known yet from a bare status callback —
    // safe to ignore, call_ended will have the full picture.
  });

  // Outbound campaign calls that never connect (no answer, busy, the
  // number rejected the call, etc.) never reach the media stream, so
  // call_ended never fires for them — this status callback is the only
  // signal the dialer gets. Anything that DID connect is left alone here;
  // call_ended will mark it COMPLETED with the real transcript/cost.
  if (event.campaign_lead_id) {
    // the runtime reports an answering machine before Twilio's own status:
    // "voicemail-left" when the campaign's message was played, "machine" when it hung up
    const terminalStatus =
      event.call_status === 'voicemail-left'
        ? 'VOICEMAIL'
        : event.call_status === 'no-answer' || event.call_status === 'busy' || event.call_status === 'machine'
        ? 'NO_ANSWER'
        : event.call_status === 'failed' || event.call_status === 'canceled'
        ? 'FAILED'
        : null;

    if (terminalStatus) {
      await db.campaignLead.update({
        where: { id: event.campaign_lead_id },
        data: { status: terminalStatus },
      }).catch(() => { /* lead may have been deleted — nothing to update */ });
    }
  }
}

async function handleCallEnded(event: any) {
  const call = await recordCallEnded(event);
  if (!call) return;
  waitUntil(summariseCall(call.id).then(() => call.campaignId ? classifyCampaignCall(call.id) : undefined));
  await checkUsageWarning(event.account_id);
  await chargeCall(event.account_id, event.call_sid, Number(event.cost?.duration_minutes ?? 0));
  await emitEvent(event.account_id, 'call.ended', {
    call_sid: event.call_sid, agent_id: event.agent_id, escalated: Boolean(event.escalated),
    duration_minutes: event.cost?.duration_minutes ?? null, cost_zar: event.cost?.total_cost_zar ?? null,
  });
}

async function recordCallEnded(event: any) {
  const { call_sid, account_id, agent_id, transcript, escalated, cost } = event;
  if (!account_id || !agent_id) return null; // agent resolution failed upstream — nothing to attach this to

  // the campaign comes from the agent lookup (inbound promotions) or from the lead being called
  const campaignId: string | null = event.campaign_id
    ?? (event.campaign_lead_id ? (await db.campaignLead.findUnique({ where: { id: event.campaign_lead_id }, select: { campaignId: true } }))?.campaignId ?? null : null);
  const call = await db.call.upsert({
    where: { callSid: call_sid },
    create: {
      callSid: call_sid,
      accountId: account_id,
      agentId: agent_id,
      campaignId,
      fromNumber: event.from_number ?? null,
      toNumber: event.to_number ?? null,
      durationMin: cost?.duration_minutes ?? null,
      escalated: Boolean(escalated),
      costBreakdown: cost ?? undefined,
    },
    update: {
      durationMin: cost?.duration_minutes ?? undefined,
      campaignId: campaignId ?? undefined,
      fromNumber: event.from_number ?? undefined,
      toNumber: event.to_number ?? undefined,
      escalated: Boolean(escalated),
      costBreakdown: cost ?? undefined,
    },
  });

  if (transcript?.length) {
    await db.transcript.upsert({
      where: { callId: call.id },
      create: { callId: call.id, turns: transcript },
      update: { turns: transcript },
    });
  }

  if (event.campaign_lead_id) {
    await db.campaignLead.update({
      where: { id: event.campaign_lead_id },
      data: { status: 'COMPLETED', callSid: call_sid },
    }).catch(() => { /* lead may have been deleted — nothing to update */ });
  }

  if (cost?.total_cost_zar) {
    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const existingUsage = await db.billingUsage.findFirst({
      where: { accountId: account_id, periodStart, periodEnd },
    });

    if (existingUsage) {
      await db.billingUsage.update({
        where: { id: existingUsage.id },
        data: {
          minutesUsed: existingUsage.minutesUsed + (cost.duration_minutes ?? 0),
          costZar: existingUsage.costZar + cost.total_cost_zar,
        },
      });
    } else {
      await db.billingUsage.create({
        data: {
          accountId: account_id,
          periodStart,
          periodEnd,
          minutesUsed: cost.duration_minutes ?? 0,
          costZar: cost.total_cost_zar,
        },
      });
    }
  }

  return call;
}
