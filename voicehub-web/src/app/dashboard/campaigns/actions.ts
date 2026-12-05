'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { CampaignStatus, CampaignType } from '@prisma/client';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { featureAllowed } from '@/lib/plan';
import { logActivity } from '@/lib/activity';
import { DEFAULT_OUTCOMES, parseLeadList } from '@/lib/campaigns';

export type CampaignResult = { ok?: string; error?: string };

const text = (form: FormData, key: string, max: number) => String(form.get(key) ?? '').trim().slice(0, max) || null;
const whole = (form: FormData, key: string, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(form.get(key)));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const time = (v: string | null, fallback: string) => (v && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fallback);
/** "2026-12-10T08:00" from a datetime-local field, read as South African time. */
const saDate = (v: string | null) => (v ? new Date(`${v}:00+02:00`) : null);

/** The settings shared by the new and edit forms; an error message when something is off. */
async function readSettings(form: FormData, accountId: string, type: CampaignType) {
  const name = text(form, 'name', 80);
  if (!name) return { error: 'Give the campaign a name.' } as const;
  const [agent, number] = await Promise.all([
    db.agent.findFirst({ where: { id: String(form.get('agentId') ?? ''), accountId } }),
    db.phoneNumber.findFirst({ where: { id: String(form.get('numberId') ?? ''), accountId } }),
  ]);
  if (!agent) return { error: 'Choose the agent for these calls.' } as const;
  if (!number) return { error: type === 'INBOUND' ? 'Choose the number this promotion uses.' : 'Choose the number to call from.' } as const;
  const outcomes = String(form.get('outcomes') ?? '').split(/[\n,]/).map((o) => o.trim().slice(0, 40)).filter(Boolean).slice(0, 10);
  const days = form.getAll('days').map(Number).filter((d) => d >= 1 && d <= 7);
  const startsAt = saDate(text(form, 'startsAt', 20));
  const endsAt = saDate(text(form, 'endsAt', 20));
  if (startsAt && endsAt && endsAt <= startsAt) return { error: 'The end date must be after the start.' } as const;
  return {
    data: {
      name, agentId: agent.id, callerNumberId: number.id,
      script: text(form, 'script', 4000), firstMessage: text(form, 'firstMessage', 500),
      voicemailMessage: type === 'OUTBOUND' ? text(form, 'voicemailMessage', 600) : null,
      outcomes: outcomes.length ? outcomes : DEFAULT_OUTCOMES,
      maxConcurrentCalls: whole(form, 'concurrent', 1, 20, 2),
      maxAttempts: whole(form, 'attempts', 1, 6, 3),
      retryHours: whole(form, 'retryHours', 1, 72, 4),
      callDays: days.length ? days : [1, 2, 3, 4, 5],
      callWindowStart: time(text(form, 'windowStart', 5), '09:00'),
      callWindowEnd: time(text(form, 'windowEnd', 5), '17:00'),
      startsAt: type === 'INBOUND' ? startsAt : null,
      endsAt: type === 'INBOUND' ? endsAt : null,
    },
  } as const;
}

export async function createCampaign(_: CampaignResult, form: FormData): Promise<CampaignResult> {
  const ws = await getWorkspace();
  if (!ws.can('AGENT_MANAGER')) return { error: 'Only managers, admins and owners can create campaigns.' };
  const type: CampaignType = form.get('type') === 'INBOUND' ? 'INBOUND' : 'OUTBOUND';
  if (type === 'OUTBOUND' && !(await featureAllowed(ws.accountId, 'campaigns'))) {
    return { error: 'Outbound campaigns are on the Business plan and custom plans. Inbound campaigns work on every plan.' };
  }
  const settings = await readSettings(form, ws.accountId, type);
  if ('error' in settings) return { error: settings.error };

  const list = type === 'OUTBOUND' ? parseLeadList(String(form.get('leads') ?? '')) : { leads: [], skipped: 0 };
  const consent = form.get('consent') === 'on';
  if (type === 'OUTBOUND') {
    if (!list.leads.length) return { error: 'Add at least one lead with a phone number: paste a list or upload a CSV.' };
    if (!consent) return { error: 'Confirm these people agreed to be contacted (POPIA) before calling them.' };
  }

  const campaign = await db.campaign.create({
    data: {
      accountId: ws.accountId, type, status: 'DRAFT', ...settings.data,
      consentAcknowledged: type === 'INBOUND' || consent,
      consentAcknowledgedBy: consent ? ws.email : null,
      consentAcknowledgedAt: consent ? new Date() : null,
    },
  });
  if (list.leads.length) {
    await db.campaignLead.createMany({ data: list.leads.map((l) => ({ campaignId: campaign.id, ...l, fields: l.fields ?? undefined })) });
  }
  await logActivity(ws.accountId, ws.email, 'campaign_created', { name: campaign.name, type, leads: list.leads.length });
  redirect(`/dashboard/campaigns/${campaign.id}${list.skipped ? `?skipped=${list.skipped}` : ''}`);
}

export async function updateCampaign(_: CampaignResult, form: FormData): Promise<CampaignResult> {
  const ws = await getWorkspace();
  if (!ws.can('AGENT_MANAGER')) return { error: 'Only managers, admins and owners can change campaigns.' };
  const campaign = await db.campaign.findFirst({ where: { id: String(form.get('campaignId') ?? ''), accountId: ws.accountId } });
  if (!campaign) return { error: 'That campaign no longer exists.' };
  const settings = await readSettings(form, ws.accountId, campaign.type);
  if ('error' in settings) return { error: settings.error };
  await db.campaign.update({ where: { id: campaign.id }, data: settings.data });
  revalidatePath(`/dashboard/campaigns/${campaign.id}`);
  return { ok: 'Saved. Calls from now on use these settings.' };
}

export async function addLeads(_: CampaignResult, form: FormData): Promise<CampaignResult> {
  const ws = await getWorkspace();
  if (!ws.can('AGENT_MANAGER')) return { error: 'Only managers, admins and owners can add leads.' };
  const campaign = await db.campaign.findFirst({ where: { id: String(form.get('campaignId') ?? ''), accountId: ws.accountId, type: 'OUTBOUND' } });
  if (!campaign) return { error: 'That campaign no longer exists.' };
  const { leads, skipped } = parseLeadList(String(form.get('leads') ?? ''));
  const existing = new Set((await db.campaignLead.findMany({ where: { campaignId: campaign.id }, select: { phone: true } })).map((l) => l.phone));
  const fresh = leads.filter((l) => !existing.has(l.phone));
  if (!fresh.length) return { error: leads.length ? 'Everyone in that list is already in this campaign.' : 'No phone numbers found. Paste one lead per line, or a CSV with a phone column.' };
  await db.campaignLead.createMany({ data: fresh.map((l) => ({ campaignId: campaign.id, ...l, fields: l.fields ?? undefined })) });
  // a finished campaign with new people to call is ready to run again
  if (campaign.status === 'COMPLETED') await db.campaign.update({ where: { id: campaign.id }, data: { status: 'PAUSED' } });
  revalidatePath(`/dashboard/campaigns/${campaign.id}`);
  const dupes = leads.length - fresh.length;
  return { ok: `Added ${fresh.length} lead${fresh.length === 1 ? '' : 's'}.${skipped + dupes ? ` Skipped ${skipped + dupes} without a valid number or already listed.` : ''}` };
}

export async function setCampaignStatus(form: FormData) {
  const ws = await getWorkspace();
  if (!ws.can('AGENT_MANAGER')) return;
  const campaign = await db.campaign.findFirst({ where: { id: String(form.get('campaignId') ?? ''), accountId: ws.accountId } });
  if (!campaign) return;
  const status = String(form.get('status')) as CampaignStatus;
  if (!['RUNNING', 'PAUSED', 'COMPLETED'].includes(status)) return;
  if (status === 'RUNNING' && campaign.type === 'OUTBOUND') {
    if (!campaign.consentAcknowledged || !(await featureAllowed(ws.accountId, 'campaigns'))) return;
  }
  // one promotion per number at a time: starting this one pauses any other running on it
  if (status === 'RUNNING' && campaign.type === 'INBOUND') {
    await db.campaign.updateMany({ where: { accountId: ws.accountId, type: 'INBOUND', status: 'RUNNING', callerNumberId: campaign.callerNumberId, id: { not: campaign.id } }, data: { status: 'PAUSED' } });
  }
  await db.campaign.update({ where: { id: campaign.id }, data: { status } });
  await logActivity(ws.accountId, ws.email, 'campaign_status', { name: campaign.name, status });
  revalidatePath(`/dashboard/campaigns/${campaign.id}`);
  revalidatePath('/dashboard/campaigns');
}

export async function markDoNotContact(form: FormData) {
  const ws = await getWorkspace();
  if (!ws.can('AGENT_MANAGER')) return;
  const lead = await db.campaignLead.findFirst({ where: { id: String(form.get('leadId') ?? ''), campaign: { accountId: ws.accountId } } });
  if (!lead) return;
  await db.doNotContact.upsert({
    where: { accountId_phone: { accountId: ws.accountId, phone: lead.phone } },
    create: { accountId: ws.accountId, phone: lead.phone, reason: 'Marked from a campaign' },
    update: {},
  });
  await db.campaignLead.update({ where: { id: lead.id }, data: { status: 'DO_NOT_CONTACT' } });
  revalidatePath(`/dashboard/campaigns/${lead.campaignId}`);
}
