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
    defaultModel: 'llama-3.3-70b-versatile',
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
 * Resolves the endpoint, key and model for an agent. Falls back to Groq when
 * the agent names an unknown provider or one whose API key isn't configured,
 * so a half-configured deployment degrades to the default instead of failing
 * every message.
 */
export function resolveLlm(provider: string | null | undefined, model: string | null | undefined) {
  const requested = provider && isLlmProvider(provider) ? provider : 'groq';
  const key = process.env[LLM_PROVIDERS[requested].apiKeyEnv] ? requested : 'groq';
  const config = LLM_PROVIDERS[key];
  return {
    provider: key,
    url: config.url,
    apiKey: process.env[config.apiKeyEnv],
    model: key === requested && model ? model : config.defaultModel,
  };
}
