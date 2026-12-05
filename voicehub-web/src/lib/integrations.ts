/**
 * Which third-party services this deployment has keys for. Only the presence
 * of each variable is read, never its value, so the result is safe to render.
 * Features check here first and degrade with a clear message instead of
 * failing deep inside a provider SDK.
 */
export type IntegrationKey = 'llm' | 'embeddings' | 'twilio' | 'runtime' | 'whatsapp' | 'payfast' | 'apollo' | 'email' | 'google' | 'inbox';

interface IntegrationDef {
  key: IntegrationKey;
  label: string;
  powers: string;
  /** Every group must have at least one variable set; any one variable within a group is enough. */
  env: string[][];
}

export const INTEGRATIONS: IntegrationDef[] = [
  { key: 'llm', label: 'Groq or OpenAI', powers: 'AI replies on web chat and WhatsApp', env: [['GROQ_API_KEY', 'OPENAI_API_KEY']] },
  { key: 'embeddings', label: 'OpenAI embeddings', powers: 'Knowledge base search', env: [['OPENAI_API_KEY']] },
  { key: 'twilio', label: 'Twilio', powers: 'Buying numbers and outbound campaign calls', env: [['TWILIO_ACCOUNT_SID'], ['TWILIO_AUTH_TOKEN']] },
  { key: 'runtime', label: 'Voice runtime', powers: 'Answering calls (Deepgram and Cartesia live on the runtime)', env: [['RUNTIME_PUBLIC_URL'], ['RUNTIME_API_SECRET']] },
  { key: 'whatsapp', label: 'WhatsApp Cloud API', powers: 'Receiving and sending WhatsApp messages', env: [['WHATSAPP_ACCESS_TOKEN'], ['WHATSAPP_APP_SECRET'], ['WHATSAPP_VERIFY_TOKEN']] },
  { key: 'payfast', label: 'PayFast', powers: 'Plan payments in Rand', env: [['PAYFAST_MERCHANT_ID'], ['PAYFAST_MERCHANT_KEY']] },
  { key: 'apollo', label: 'Apollo', powers: 'Storing each workspace’s Apollo key for lead search', env: [['APOLLO_KEY_ENCRYPTION_SECRET']] },
  { key: 'email', label: 'Email (Resend)', powers: 'Password reset emails; without it, admins share reset links', env: [['RESEND_API_KEY'], ['EMAIL_FROM']] },
  { key: 'inbox', label: 'Email inbox (Resend receiving)', powers: 'Customer emails arriving as conversations', env: [['RESEND_API_KEY'], ['EMAIL_FROM'], ['RESEND_INBOUND_SECRET'], ['INBOUND_EMAIL_DOMAIN']] },
  { key: 'google', label: 'Google Calendar', powers: 'Letting workspaces connect a calendar so agents can book appointments', env: [['GOOGLE_CLIENT_ID'], ['GOOGLE_CLIENT_SECRET']] },
];

// A value copied from .env.example ("your-groq-key", "xxx", "changeme") is not a key.
const PLACEHOLDER = /your|xxx|changeme|placeholder|replace|<|>/i;
export const hasKey = (name: string) => {
  const value = process.env[name]?.trim();
  return !!value && !PLACEHOLDER.test(value);
};

export function isConfigured(key: IntegrationKey): boolean {
  const def = INTEGRATIONS.find((i) => i.key === key);
  return !!def && def.env.every((group) => group.some(hasKey));
}

export function integrationStatus() {
  return INTEGRATIONS.map((def) => ({
    key: def.key,
    label: def.label,
    powers: def.powers,
    configured: def.env.every((group) => group.some(hasKey)),
    missing: def.env.filter((group) => !group.some(hasKey)).map((group) => group.join(' or ')),
  }));
}

/** Thrown when a feature needs a service whose keys aren't set yet; the message is safe to show. */
export class NotConfiguredError extends Error {
  constructor(public readonly integration: IntegrationKey, message: string) {
    super(message);
    this.name = 'NotConfiguredError';
  }
}

export function requireIntegration(key: IntegrationKey, message: string) {
  if (!isConfigured(key)) throw new NotConfiguredError(key, message);
}
