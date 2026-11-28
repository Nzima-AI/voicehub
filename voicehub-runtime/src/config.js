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
  },

  llm: {
    provider: process.env.LLM_PROVIDER || 'groq',
    groqApiKey: process.env.GROQ_API_KEY,
    groqModel: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    openaiApiKey: process.env.OPENAI_API_KEY,
    openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    fallbackBaseUrl: process.env.LLM_FALLBACK_BASE_URL,
    fallbackApiKey: process.env.LLM_FALLBACK_API_KEY,
    fallbackModel: process.env.LLM_FALLBACK_MODEL,
  },

  cartesia: {
    apiKey: required('CARTESIA_API_KEY'),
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
