import type { Campaign, CampaignLead } from '@prisma/client';
import { db } from './db';
import { modelParams, resolveLlm } from './llmProviders';

export const CAMPAIGN_STATUS = { DRAFT: 'Draft', RUNNING: 'Running', PAUSED: 'Paused', COMPLETED: 'Finished' } as const;
export const LEAD_STATUS = { PENDING: 'Waiting', QUEUED: 'Waiting', CALLING: 'Calling', COMPLETED: 'Reached', NO_ANSWER: 'No answer', FAILED: 'Failed', DO_NOT_CONTACT: 'Do not call', VOICEMAIL: 'Voicemail left' } as const;
export const DEFAULT_OUTCOMES = ['Interested', 'Call back', 'Not interested', 'Wrong number'];
export const WEEKDAYS = [
  { value: 1, label: 'Mon' }, { value: 2, label: 'Tue' }, { value: 3, label: 'Wed' }, { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' }, { value: 6, label: 'Sat' }, { value: 7, label: 'Sun' },
];

type Vars = Record<string, string>;

/** The values a script can use for one lead: {{name}}, {{first_name}}, {{company}}, {{title}} and any imported column. */
export function leadVars(lead: Pick<CampaignLead, 'name' | 'company' | 'title' | 'phone' | 'email' | 'fields'> | null): Vars {
  if (!lead) return {};
  const vars: Vars = {
    name: lead.name ?? '', first_name: (lead.name ?? '').split(/\s+/)[0] ?? '',
    company: lead.company ?? '', title: lead.title ?? '', phone: lead.phone, email: lead.email ?? '',
  };
  for (const [key, value] of Object.entries((lead.fields as Record<string, unknown> | null) ?? {})) {
    if (value !== null && value !== undefined) vars[key] ??= String(value);
  }
  return vars;
}

/** Fills {{placeholders}}; one with no value becomes empty, and the spacing around it is tidied. */
export function fillTemplate(text: string, vars: Vars) {
  return text
    .replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, key: string) => vars[key.toLowerCase()] ?? '')
    .replace(/ +([,.!?])/g, '$1').replace(/ {2,}/g, ' ').trim();
}

/** What the agent is told on a campaign call, on top of its own instructions. */
export function campaignPrompt(campaign: Pick<Campaign, 'name' | 'type' | 'script' | 'outcomes'>, vars: Vars) {
  const lines = [
    `\n\nThis call is part of the "${campaign.name}" ${campaign.type === 'INBOUND' ? 'promotion: the caller is likely responding to it' : 'campaign: you are calling this person on the business’s behalf'}.`,
  ];
  if (vars.name) lines.push(`You are speaking with ${vars.name}${vars.company ? ` from ${vars.company}` : ''}.`);
  if (campaign.script?.trim()) lines.push(fillTemplate(campaign.script, vars));
  return lines.join(' ');
}

/** The inbound campaign a number answers as right now, if any. */
export async function activeInboundCampaign(phoneNumberId: string, now = new Date()) {
  return db.campaign.findFirst({
    where: {
      type: 'INBOUND', status: 'RUNNING', callerNumberId: phoneNumberId,
      AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
    },
    orderBy: { createdAt: 'desc' },
  });
}

/** South African numbers in any common form ("082 123 4567", "27821234567", "+27 82…") to E.164; null if it isn't one. */
export function toE164(raw: string) {
  const digits = raw.replace(/[^\d+]/g, '');
  if (/^\+\d{9,15}$/.test(digits)) return digits;
  const d = digits.replace(/^\+/, '');
  if (/^0\d{9}$/.test(d)) return `+27${d.slice(1)}`;
  if (/^27\d{9}$/.test(d)) return `+${d}`;
  return null;
}

/** Splits one CSV line, honouring quotes. */
function splitCsvLine(line: string, sep: string) {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted; }
    else if (ch === sep && !quoted) { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const COLUMN = {
  name: /^(full ?name|name|contact|contact name)$/i,
  first: /^(first ?name|firstname|given name)$/i,
  last: /^(last ?name|lastname|surname)$/i,
  phone: /^(phone|phone number|mobile|cell|cellphone|number|tel|telephone|msisdn)$/i,
  email: /^(e-?mail|email address)$/i,
  company: /^(company|business|organisation|organization)$/i,
  title: /^(title|job title|role|position)$/i,
};

export interface ImportedLead { name: string | null; phone: string; email: string | null; company: string | null; title: string | null; fields: Record<string, string> | null }

/**
 * Reads a pasted or uploaded list (CSV, semicolon or tab separated, with a
 * header row or just "name, phone" lines). Unknown columns are kept for the
 * script. Rows without a usable phone number, and repeats, are skipped.
 */
export function parseLeadList(text: string, limit = 5000) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return { leads: [] as ImportedLead[], skipped: 0 };
  const sep = ['\t', ';', ','].find((c) => lines[0].includes(c)) ?? ',';
  const first = splitCsvLine(lines[0], sep);
  const hasHeader = first.some((cell) => Object.values(COLUMN).some((re) => re.test(cell))) && !first.some((cell) => toE164(cell));
  const header = hasHeader ? first.map((h) => h.trim()) : null;
  const rows = (hasHeader ? lines.slice(1) : lines).map((l) => splitCsvLine(l, sep));

  const leads: ImportedLead[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const cells of rows) {
    let lead: ImportedLead | null = null;
    if (header) {
      const get = (re: RegExp) => { const i = header.findIndex((h) => re.test(h)); return i >= 0 ? cells[i]?.trim() || null : null; };
      const phone = toE164(get(COLUMN.phone) ?? '');
      if (phone) {
        const name = get(COLUMN.name) ?? ([get(COLUMN.first), get(COLUMN.last)].filter(Boolean).join(' ') || null);
        const fields: Record<string, string> = {};
        header.forEach((h, i) => {
          if (Object.values(COLUMN).some((re) => re.test(h)) || !cells[i]) return;
          const key = h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
          if (key) fields[key] = cells[i].slice(0, 200);
        });
        lead = { name, phone, email: get(COLUMN.email), company: get(COLUMN.company), title: get(COLUMN.title), fields: Object.keys(fields).length ? fields : null };
      }
    } else {
      const phoneCell = cells.find((c) => toE164(c));
      const phone = phoneCell ? toE164(phoneCell) : null;
      if (phone) {
        const rest = cells.filter((c) => c !== phoneCell && c);
        lead = { name: rest[0] ?? null, phone, email: rest.find((c) => c.includes('@')) ?? null, company: rest.filter((c) => !c.includes('@'))[1] ?? null, title: null, fields: null };
      }
    }
    if (!lead || seen.has(lead.phone)) { skipped++; continue; }
    seen.add(lead.phone);
    leads.push({ ...lead, name: lead.name?.slice(0, 120) ?? null, company: lead.company?.slice(0, 120) ?? null });
    if (leads.length >= limit) break;
  }
  return { leads, skipped };
}

/** True on the campaign's calling days, in South African time. */
export function isCallingDay(days: number[], now = new Date()) {
  const name = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Johannesburg', weekday: 'short' }).format(now);
  const iso = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(name) + 1;
  return days.includes(iso);
}

/**
 * After a campaign call: the AI reads the transcript and picks one of the
 * campaign's outcomes, with a one-line note for the team. Never throws.
 */
export async function classifyCampaignCall(callId: string) {
  try {
    const call = await db.call.findUnique({
      where: { id: callId },
      include: { transcript: true, campaign: true, agent: { select: { llmProvider: true, llmModel: true } } },
    });
    if (!call?.campaign || !call.transcript || call.outcome) return;
    const turns = ((call.transcript.turns as unknown as { role: string; text: string }[]) ?? []).filter((t) => t.text?.trim());
    const outcomes = call.campaign.outcomes.length ? call.campaign.outcomes : DEFAULT_OUTCOMES;
    let outcome: string | null = null;
    let note: string | null = null;
    if (turns.length < 2) {
      outcome = 'No conversation';
    } else {
      const llm = resolveLlm(call.agent.llmProvider, call.agent.llmModel);
      if (!llm.apiKey) return;
      const res = await fetch(llm.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${llm.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: llm.model, ...modelParams(llm.model), temperature: 0, max_tokens: 300, response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: `You label phone calls for a business's "${call.campaign.name}" campaign. Reply with JSON only: {"outcome": one of ${JSON.stringify(outcomes)}, "note": one short sentence for the team, e.g. when to call back or what they asked for}. Pick the closest outcome.` },
            { role: 'user', content: turns.map((t) => `${t.role === 'user' || t.role === 'caller' ? 'Customer' : 'Agent'}: ${t.text.trim()}`).join('\n').slice(-10_000) },
          ],
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) throw new Error(`Outcome request failed: ${res.status}`);
      const parsed = JSON.parse((await res.json()).choices?.[0]?.message?.content ?? '{}');
      outcome = outcomes.find((o) => o.toLowerCase() === String(parsed.outcome ?? '').toLowerCase()) ?? null;
      note = typeof parsed.note === 'string' ? parsed.note.slice(0, 500) : null;
    }
    if (!outcome) return;
    await db.call.update({ where: { id: call.id }, data: { outcome, outcomeNote: note } });
    await db.campaignLead.updateMany({ where: { callSid: call.callSid }, data: { outcome, outcomeNote: note } });
  } catch (err) {
    console.error('[campaigns] outcome failed:', err);
  }
}
