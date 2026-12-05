import { db } from './db';
import { LANGUAGES } from './languages';
import { featureAllowed } from './plan';
import { isLlmProvider, LLM_PROVIDERS } from './llmProviders';

type ChannelValue = 'VOICE' | 'WHATSAPP' | 'WEBCHAT';

/** The agent fields from the agent form, shared by create and edit. WhatsApp is dropped when the plan doesn't include it. */
export async function agentDataFromForm(formData: FormData, accountId: string) {
  const triggerPhrases = String(formData.get('escalationTriggerPhrases') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  let channels = formData.getAll('channels').map(String) as ChannelValue[];
  let whatsappRemoved = false;
  if (channels.includes('WHATSAPP') && !(await featureAllowed(accountId, 'whatsapp'))) {
    channels = channels.filter((c) => c !== 'WHATSAPP');
    whatsappRemoved = true;
  }
  const provider = String(formData.get('llmProvider') ?? 'groq');
  const llmProvider = isLlmProvider(provider) ? provider : 'groq';
  const days = formData.getAll('businessDays').map(String).filter((d) => /^[1-7]$/.test(d));
  return {
    whatsappRemoved,
    data: {
      name: String(formData.get('name')),
      systemPrompt: String(formData.get('systemPrompt')),
      firstMessage: String(formData.get('firstMessage') ?? '') || null,
      ttsVoiceId: String(formData.get('ttsVoiceId') ?? '') || null,
      llmProvider,
      llmModel: String(formData.get('llmModel') ?? '').trim() || LLM_PROVIDERS[llmProvider].defaultModel,
      channels: channels.length ? channels : (['VOICE'] as ChannelValue[]),
      knowledgeBaseId: String(formData.get('knowledgeBaseId') ?? '') || null,
      businessHoursEnabled: formData.get('businessHoursEnabled') === 'on',
      businessHoursStart: String(formData.get('businessHoursStart') ?? '08:00'),
      businessHoursEnd: String(formData.get('businessHoursEnd') ?? '17:00'),
      businessDays: days.length ? days.join(',') : '1,2,3,4,5',
      afterHoursMessage: String(formData.get('afterHoursMessage') ?? '') || null,
      recordCalls: formData.get('recordCalls') === 'on',
      language: LANGUAGES.some((l) => l.code === formData.get('language')) ? String(formData.get('language')) : 'en',
      matchCustomerLanguage: formData.get('matchCustomerLanguage') === 'on',
      escalation: { sip_uri: String(formData.get('escalationSipUri') ?? ''), trigger_phrases: triggerPhrases },
    },
  };
}

const SNAPSHOT_FIELDS = ['name', 'systemPrompt', 'firstMessage', 'llmProvider', 'llmModel', 'ttsVoiceId', 'channels', 'knowledgeBaseId', 'escalation', 'tools', 'businessHoursEnabled', 'businessHoursStart', 'businessHoursEnd', 'businessDays', 'afterHoursMessage', 'recordCalls', 'language', 'matchCustomerLanguage'] as const;

/** Saves the agent's current settings as the next version. */
export async function snapshotAgent(agentId: string, savedBy: string | null) {
  const agent = await db.agent.findUnique({ where: { id: agentId } });
  if (!agent) return;
  const last = await db.agentVersion.findFirst({ where: { agentId }, orderBy: { version: 'desc' }, select: { version: true } });
  const snapshot = Object.fromEntries(SNAPSHOT_FIELDS.map((k) => [k, (agent as any)[k]]));
  await db.agentVersion.create({ data: { agentId, version: (last?.version ?? 0) + 1, snapshot, savedBy } });
}

/** Puts an earlier version back, saving the current one first so the restore can itself be undone. */
export async function restoreAgentVersion(agentId: string, versionId: string, savedBy: string | null) {
  const version = await db.agentVersion.findFirst({ where: { id: versionId, agentId } });
  if (!version) return false;
  await snapshotAgent(agentId, savedBy);
  const s = version.snapshot as Record<string, any>;
  await db.agent.update({ where: { id: agentId }, data: Object.fromEntries(SNAPSHOT_FIELDS.filter((k) => k in s).map((k) => [k, s[k]])) });
  return true;
}
