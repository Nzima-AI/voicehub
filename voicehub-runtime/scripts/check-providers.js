/**
 * One-off check against the real providers with the service's own keys:
 * speaks a sentence through the configured text-to-speech and asks the LLM
 * one question with the call's reply cap. Run it as a Render job:
 *   node scripts/check-providers.js
 * Prints only sizes and timings, never keys or audio.
 */
const config = require('../src/config');
const { ConversationSession } = require('../src/services/llmEngine');

async function checkTts() {
  const mod = config.ttsProvider === 'cartesia' ? require('../src/services/cartesiaTts') : require('../src/services/deepgramTts');
  let frames = 0;
  const started = Date.now();
  const tts = mod.openTtsSession({ onAudioFrames: (f) => { frames += f.length; }, onError: (e) => console.error('tts error', e?.message || e) });
  await tts.speak('Hi, thanks for calling Rosebank Hardware. How can I help you today?');
  await tts.speak('Our store is open from eight until five on weekdays.');
  tts.close();
  console.log(`tts ${config.ttsProvider}: ${frames} frames = ${(frames * 0.02).toFixed(1)}s of audio in ${Date.now() - started}ms`);
}

async function checkLlm() {
  const session = new ConversationSession({ systemPrompt: 'You are the front desk for Rosebank Hardware, a hardware store in Johannesburg. Open weekdays 08:00-17:00.', llm: { provider: 'groq' } });
  session.addUserTurn('Hi, what are your hours and do you deliver to Soweto?');
  const started = Date.now();
  const reply = await session.generateReply({});
  console.log(`llm ${session.primary.model}: ${reply.length} chars in ${Date.now() - started}ms: "${reply.slice(0, 200)}"`);
}

(async () => {
  for (const [name, fn] of [['tts', checkTts], ['llm', checkLlm]]) {
    try { await fn(); } catch (err) { console.error(`${name} failed:`, err.message); process.exitCode = 1; }
  }
  setTimeout(() => process.exit(), 500);
})();
