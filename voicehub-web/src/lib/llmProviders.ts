import { hasKey } from './integrations';

/**
 * OpenAI-compatible chat-completions endpoints an agent can run on. Mirrors
 * the voice runtime's provider table (voicehub-runtime/src/services/llmEngine.js)
 * so Agent.llmProvider / llmModel mean the same thing on every channel.
 */
export const LLM_PROVIDERS = {
  groq: {
    label: 'Groq',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    apiKeyEnv: 'GROQ_API_KEY',
    // cheap, fast and good at tools; Groq retired the Llama 3.x models for this account in 2026
    defaultModel: 'openai/gpt-oss-20b',
  },
  openai: {
    label: 'OpenAI',
    url: 'https://api.openai.com/v1/chat/completions',
    apiKeyEnv: 'OPENAI_API_KEY',
    defaultModel: 'gpt-4o-mini',
  },
} as const;

export type LlmProviderKey = keyof typeof LLM_PROVIDERS;

export function isLlmProvider(value: string): value is LlmProviderKey {
  return value in LLM_PROVIDERS;
}

/**
 * Resolves the endpoint, key and model for an agent. Falls back to whichever
 * provider has a key when the agent names an unknown provider or one whose
 * key isn't configured, so a half-configured deployment still answers. With
 * no key at all, apiKey is undefined and the caller hands the thread to a person.
 */
/** Models providers have withdrawn; agents saved with one run on their provider's default instead. */
const RETIRED_MODELS = new Set(['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'llama3-70b-8192', 'llama3-8b-8192', 'mixtral-8x7b-32768', 'gemma2-9b-it']);

/** Extra request fields a model needs: gpt-oss thinks before answering, and "low" keeps that quick and cheap. */
export function modelParams(model: string): Record<string, unknown> {
  return model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {};
}

export function resolveLlm(provider: string | null | undefined, model: string | null | undefined) {
  const requested = provider && isLlmProvider(provider) ? provider : 'groq';
  // The requested provider if its key is set, else any provider that has one.
  const withKey = (Object.keys(LLM_PROVIDERS) as LlmProviderKey[]).find((k) => hasKey(LLM_PROVIDERS[k].apiKeyEnv));
  const key = hasKey(LLM_PROVIDERS[requested].apiKeyEnv) ? requested : withKey ?? requested;
  const config = LLM_PROVIDERS[key];
  return {
    provider: key,
    url: config.url,
    apiKey: hasKey(config.apiKeyEnv) ? process.env[config.apiKeyEnv] : undefined,
    model: key === requested && model && !RETIRED_MODELS.has(model) ? model : config.defaultModel,
  };
}
