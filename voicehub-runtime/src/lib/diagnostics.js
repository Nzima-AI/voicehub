const config = require('../config');
const { ConversationSession } = require('../services/llmEngine');

/**
 * Checks the live providers with this service's own keys: speaks two
 * sentences through the configured text-to-speech and asks the LLM one
 * question with the call's reply cap. Reports sizes and timings only.
 */
async function checkProviders() {
  const out = {};
  try {
    const mod = config.ttsProvider === 'cartesia' ? require('../services/cartesiaTts') : require('../services/deepgramTts');
    let frames = 0;
    const started = Date.now();
    const tts = mod.openTtsSession({ onAudioFrames: (f) => { frames += f.length; } });
    await tts.speak('Hi, thanks for calling Rosebank Hardware. How can I help you today?');
    await tts.speak('Our store is open from eight until five on weekdays.');
    tts.close();
    out.tts = { provider: config.ttsProvider, audioSeconds: Number((frames * 0.02).toFixed(1)), ms: Date.now() - started, ok: frames > 0 };
  } catch (err) {
    out.tts = { provider: config.ttsProvider, ok: false, error: err.message };
  }
  try {
    const session = new ConversationSession({ systemPrompt: 'You are the front desk for Rosebank Hardware, a hardware store in Johannesburg. Open weekdays 08:00-17:00.', llm: { provider: 'groq' } });
    session.addUserTurn('Hi, what are your hours and do you deliver to Soweto?');
    const started = Date.now();
    const reply = await session.generateReply({});
    out.llm = { model: session.primary.model, chars: reply.length, ms: Date.now() - started, reply: reply.slice(0, 240), ok: reply.length > 0 && !reply.startsWith('Sorry, I') };
  } catch (err) {
    out.llm = { ok: false, error: err.message };
  }
  // the models this Groq key can use, so a retired default shows up here
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: `Bearer ${config.llm.groqApiKey}` }, signal: AbortSignal.timeout(10_000) });
    const data = await res.json();
    out.groqModels = (data.data ?? []).filter((m) => m.active !== false).map((m) => m.id).sort();
  } catch (err) {
    out.groqModels = { error: err.message };
  }
  return out;
}

module.exports = { checkProviders };
