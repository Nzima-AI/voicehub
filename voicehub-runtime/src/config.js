require('dotenv').config();

function required(name, fallback = undefined) {
  const val = process.env[name] ?? fallback;
  if (val === undefined) {
    // Don't throw at import time in dev — just warn. Fails loudly the first time it's actually used.
    console.warn(`[config] Missing env var ${name} — features depending on it will fail at runtime.`);
  }
  return val;
}

module.exports = {
  port: Number(process.env.PORT || 8080),
  // Render sets RENDER_EXTERNAL_HOSTNAME automatically; PUBLIC_HOSTNAME overrides
  // it (e.g. a custom domain). Twilio signature checks and the wss:// stream
  // URL are both built from this, so it must be the real public hostname.
  publicHostname: required('PUBLIC_HOSTNAME', process.env.RENDER_EXTERNAL_HOSTNAME || 'localhost:8080'),

  twilio: {
    accountSid: required('TWILIO_ACCOUNT_SID'),
    authToken: required('TWILIO_AUTH_TOKEN'),
    validateSignature: process.env.TWILIO_VALIDATE_SIGNATURE !== 'false',
  },

  deepgram: {
    apiKey: required('DEEPGRAM_API_KEY'),
    model: process.env.DEEPGRAM_MODEL || 'nova-2',
    // Aura voice for text-to-speech when TTS_PROVIDER is deepgram (the default)
    ttsModel: process.env.DEEPGRAM_TTS_MODEL || 'aura-2-thalia-en',
  },

  // deepgram: Aura on the same key as speech-to-text, no monthly plan; cartesia: Sonic
  ttsProvider: process.env.TTS_PROVIDER === 'cartesia' ? 'cartesia' : 'deepgram',

  llm: {
    provider: process.env.LLM_PROVIDER || 'groq',
    groqApiKey: process.env.GROQ_API_KEY,
    groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
    openaiApiKey: process.env.OPENAI_API_KEY,
    openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    fallbackBaseUrl: process.env.LLM_FALLBACK_BASE_URL,
    fallbackApiKey: process.env.LLM_FALLBACK_API_KEY,
    fallbackModel: process.env.LLM_FALLBACK_MODEL,
    // Spoken replies are short; the cap keeps a rambling answer from running up AI and voice costs.
    // includes gpt-oss's (low-effort) thinking tokens, so a little headroom over the spoken reply
    maxReplyTokens: Number(process.env.LLM_MAX_REPLY_TOKENS || 320),
    // Messages kept besides the instructions; older turns are dropped so every turn doesn't resend the whole call.
    historyMessages: Number(process.env.LLM_HISTORY_MESSAGES || 16),
  },

  call: {
    // dead air: ask once after this long, then say goodbye and hang up after the second limit
    silencePromptMs: Number(process.env.CALL_SILENCE_PROMPT_SECONDS || 20) * 1000,
    silenceHangupMs: Number(process.env.CALL_SILENCE_HANGUP_SECONDS || 35) * 1000,
    maxMinutes: Number(process.env.CALL_MAX_MINUTES || 15),
  },

  cartesia: {
    apiKey: process.env.TTS_PROVIDER === 'cartesia' ? required('CARTESIA_API_KEY') : process.env.CARTESIA_API_KEY,
    model: process.env.CARTESIA_MODEL || 'sonic-3',
    defaultVoiceId: process.env.CARTESIA_DEFAULT_VOICE_ID,
  },

  controlPlane: {
    apiBase: required('CONTROL_PLANE_API_BASE'),
    apiSecret: required('CONTROL_PLANE_API_SECRET'),
  },

  rates: {
    sttPerMin: Number(process.env.RATE_STT_PER_MIN || 0.073),
    llmPerMin: Number(process.env.RATE_LLM_PER_MIN || 0.034),
    ttsPerMin: Number(process.env.RATE_TTS_PER_MIN || 0.169),
    platformMarkupPerMin: Number(process.env.RATE_PLATFORM_MARKUP_PER_MIN || 0.30),
  },

  logLevel: process.env.LOG_LEVEL || 'info',
};
