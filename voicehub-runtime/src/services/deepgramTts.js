const WebSocket = require('ws');
const { v4: uuid } = require('uuid');
const config = require('../config');
const logger = require('../lib/logger');
const metrics = require('../lib/metrics');
const { toTwilioFrames } = require('./audioUtils');

const SPEAK_TIMEOUT_MS = 10_000;
const CLEAR_TIMEOUT_MS = 1500;
const MAX_TEXT = 2000; // Deepgram's limit per Speak message

/**
 * Deepgram Aura text-to-speech over one websocket per call, with the same
 * interface as cartesiaTts.js (speak / cancel / close). It uses the Deepgram
 * key the call already has for speech-to-text, costs about $0.030 per 1,000
 * characters with no monthly plan, and streams 8kHz mu-law, which is exactly
 * what Twilio plays, so nothing is converted on the hot path.
 *
 * The socket speaks one phrase at a time: "Speak" queues text, "Flush" makes
 * Deepgram synthesise it and answer "Flushed", which ends the phrase; "Clear"
 * drops whatever is still being generated (barge-in).
 */
function openTtsSession({ voiceId, onAudioFrames, onError, onSpeakStart, onSpeakEnd }) {
  // an agent voice id from Cartesia means nothing here; Deepgram voices are "aura-…" model names
  const model = voiceId && /^aura-/.test(voiceId) ? voiceId : config.deepgram.ttsModel;
  const url = `wss://api.deepgram.com/v1/speak?model=${encodeURIComponent(model)}&encoding=mulaw&sample_rate=8000`;
  const ws = new WebSocket(url, { headers: { Authorization: `Token ${config.deepgram.apiKey}` } });
  let current = null; // { id, resolve, reject, timeoutHandle }
  let clearing;
  let confirmClear;
  let clearTimer;
  let chain = Promise.resolve();

  const opened = new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
  opened.catch(() => { /* surfaced per-phrase in speak() */ });

  const finish = (err) => {
    if (!current) return;
    clearTimeout(current.timeoutHandle);
    const { id, resolve, reject } = current;
    current = null;
    onSpeakEnd?.(id);
    if (err) reject(err); else resolve();
  };

  const endClear = (error) => {
    clearTimeout(clearTimer);
    const confirm = confirmClear;
    confirmClear = clearing = undefined;
    confirm?.(error);
  };

  ws.on('message', (data, isBinary) => {
    if (isBinary) {
      if (data.length && current && !clearing) {
        current.hasAudio = true;
        onAudioFrames?.(toTwilioFrames(Buffer.from(data)), current.id);
      }
      return;
    }
    let msg;
    try { msg = JSON.parse(data.toString()); } catch { return; }
    if (msg.type === 'Flushed' && current && !clearing) {
      finish(current.hasAudio ? undefined : new Error('Deepgram finished without returning audio'));
    } else if (msg.type === 'Cleared') endClear();
    else if (msg.type === 'Warning') logger.warn({ msg }, 'Deepgram TTS warning');
    else if (msg.type === 'Error' || msg.err_code) {
      onError?.(msg);
      metrics.incCounter('voicehub_deepgram_tts_error_total');
      finish(new Error(msg.description || msg.err_msg || 'Deepgram TTS error'));
    }
  });

  ws.on('error', (err) => {
    logger.error({ err }, 'Deepgram TTS socket error');
    onError?.(err);
  });

  ws.on('close', () => {
    const error = new Error('Deepgram TTS socket closed before this phrase finished');
    endClear(error);
    finish(error);
  });

  /** Speaks one phrase; resolves when Deepgram has sent all of its audio. Phrases queue in order. */
  function speak(text) {
    const run = async () => {
      await opened;
      if (clearing) {
        const error = await clearing;
        if (error) throw error;
      }
      if (ws.readyState !== WebSocket.OPEN) throw new Error('Deepgram TTS socket is closed');
      await new Promise((resolve, reject) => {
        const id = uuid();
        current = {
          id, resolve, reject, hasAudio: false,
          timeoutHandle: setTimeout(() => {
            metrics.incCounter('voicehub_deepgram_tts_timeout_total');
            finish(new Error(`Deepgram did not finish this phrase within ${SPEAK_TIMEOUT_MS}ms`));
          }, SPEAK_TIMEOUT_MS),
        };
        onSpeakStart?.(id, text);
        ws.send(JSON.stringify({ type: 'Speak', text: text.slice(0, MAX_TEXT) }));
        ws.send(JSON.stringify({ type: 'Flush' }));
      });
    };
    const next = chain.then(run, run);
    chain = next.catch(() => {});
    return next;
  }

  /** Barge-in: drop the phrase being generated. Its speak() resolves, since being interrupted isn't an error. */
  function cancel(id) {
    if (!current || (id && current.id !== id)) return;
    if (ws.readyState === WebSocket.OPEN) {
      clearing = new Promise((resolve) => { confirmClear = resolve; });
      clearTimer = setTimeout(() => {
        endClear(new Error('Deepgram did not acknowledge the interruption'));
        ws.terminate();
      }, CLEAR_TIMEOUT_MS);
      ws.send(JSON.stringify({ type: 'Clear' }));
    }
    finish();
  }

  function close() {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'Close' }));
    ws.close();
  }

  return { speak, cancel, close };
}

module.exports = { openTtsSession };
