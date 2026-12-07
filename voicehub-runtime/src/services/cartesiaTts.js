const WebSocket = require('ws');
const { v4: uuid } = require('uuid');
const config = require('../config');
const logger = require('../lib/logger');
const metrics = require('../lib/metrics');
const { pcm16ToMulaw, resamplePcm16, toTwilioFrames } = require('./audioUtils');

const CARTESIA_WS_URL = 'wss://api.cartesia.ai/tts/websocket';
const CARTESIA_VERSION = '2026-03-01';
const SPEAK_TIMEOUT_MS = 10_000;
// Twilio Media Streams want 8kHz mu-law, and Cartesia can emit it natively.
const OUTPUT_FORMAT = { container: 'raw', encoding: 'pcm_mulaw', sample_rate: 8000 };

/**
 * Opens one Cartesia streaming session for the call and exposes speak(text)
 * which resolves once audio frames for that sentence have been emitted via
 * onAudioFrames. Requests raw mu-law/8000 output directly when the account's
 * plan supports it, so no local resampling is needed on the hot path; falls
 * back to PCM16 -> mu-law conversion (audioUtils) otherwise.
 *
 * NOTE: verify the exact message schema against current Cartesia API docs
 * before going to production — this follows their documented websocket
 * "context" streaming pattern (context_id groups a phrase, output_format
 * picks the codec) as of the Sonic-2 release, but wire formats do shift.
 * This can't be fully verified without a live Cartesia account to test
 * against, so two things are done to make a mismatch visible rather than
 * a silent hang: an unrecognized message `type` is logged loudly (not
 * ignored), and speak() always resolves/rejects within SPEAK_TIMEOUT_MS —
 * mediaStreamHandler.js awaits speak() per sentence, so without this a
 * wire-format drift would freeze the entire call rather than fail loudly.
 */
function openTtsSession({ voiceId = config.cartesia.defaultVoiceId, onAudioFrames, onError, onSpeakStart, onSpeakEnd }) {
  const ws = new WebSocket(`${CARTESIA_WS_URL}?api_key=${config.cartesia.apiKey}&cartesia_version=${CARTESIA_VERSION}`);
  const pending = new Map(); // contextId -> { resolve, reject, sawAnyAudio, timeoutHandle }

  // The first message (the agent's greeting) is spoken the instant the call
  // starts — usually before this socket has finished its handshake.
  // ws.send() throws on a CONNECTING socket, so every send waits on this.
  const opened = new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
  opened.catch(() => { /* surfaced per-phrase in speak() */ });

  ws.on('open', () => logger.debug('Cartesia TTS socket open'));

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    const ctx = pending.get(msg.context_id);
    if (!ctx) return;

    if (msg.type === 'chunk' && msg.data) {
      ctx.sawAnyAudio = true;
      // Chunk messages don't echo output_format back — the encoding is
      // whatever speak() requested (OUTPUT_FORMAT below), not a per-message field.
      const audioBuffer = Buffer.from(msg.data, 'base64');
      const mulaw = OUTPUT_FORMAT.encoding === 'pcm_mulaw'
        ? audioBuffer
        : pcm16ToMulaw(resamplePcm16(audioBuffer, OUTPUT_FORMAT.sample_rate, 8000));
      onAudioFrames?.(toTwilioFrames(mulaw), msg.context_id);
    } else if (msg.type === 'done') {
      clearTimeout(ctx.timeoutHandle);
      onSpeakEnd?.(msg.context_id);
      ctx.resolve();
      pending.delete(msg.context_id);
    } else if (msg.type === 'error') {
      clearTimeout(ctx.timeoutHandle);
      onSpeakEnd?.(msg.context_id);
      onError?.(msg);
      ctx.reject(new Error(msg.message || msg.title || msg.error || 'Cartesia TTS error'));
      pending.delete(msg.context_id);
    } else {
      // Anything else is either a message type this integration doesn't
      // know about yet, or a wire-format drift from Cartesia's side —
      // either way, loud and visible beats silently doing nothing.
      logger.warn({ msg }, 'Cartesia sent an unrecognized message type — possible wire-format drift, see cartesiaTts.js');
      metrics.incCounter('voicehub_cartesia_unrecognized_message_total');
    }
  });

  ws.on('error', (err) => {
    logger.error({ err }, 'Cartesia TTS socket error');
    metrics.incCounter('voicehub_cartesia_socket_error_total');
    onError?.(err);
  });

  ws.on('close', () => {
    logger.debug('Cartesia TTS socket closed');
    // Any phrase still waiting on a response when the socket drops would
    // otherwise hang forever — fail them explicitly so the call can recover
    // via generateReply's existing "having trouble" fallback.
    for (const [contextId, ctx] of pending) {
      clearTimeout(ctx.timeoutHandle);
      onSpeakEnd?.(contextId);
      ctx.reject(new Error('Cartesia socket closed before this phrase finished'));
    }
    pending.clear();
  });

  async function speak(text) {
    await opened;
    if (ws.readyState !== WebSocket.OPEN) throw new Error('Cartesia socket is closed');
    return new Promise((resolve, reject) => {
      const contextId = uuid();

      const timeoutHandle = setTimeout(() => {
        pending.delete(contextId);
        onSpeakEnd?.(contextId);
        metrics.incCounter('voicehub_cartesia_speak_timeout_total');
        reject(new Error(`Cartesia did not finish this phrase within ${SPEAK_TIMEOUT_MS}ms`));
      }, SPEAK_TIMEOUT_MS);

      pending.set(contextId, { resolve, reject, sawAnyAudio: false, timeoutHandle });
      onSpeakStart?.(contextId, text);

      ws.send(JSON.stringify({
        context_id: contextId,
        model_id: config.cartesia.model,
        transcript: text,
        voice: { mode: 'id', id: voiceId },
        output_format: OUTPUT_FORMAT,
        language: 'en',
        continue: false,
      }));
    });
  }

  /**
   * Barge-in: tell Cartesia to stop generating for a given phrase immediately.
   * Resolves (not rejects) the phrase's speak() promise — the caller awaiting
   * it isn't in an error state, it was interrupted, and leaving the promise
   * unsettled would hang that conversational turn forever.
   */
  function cancel(contextId) {
    if (!contextId) return;
    const ctx = pending.get(contextId);
    pending.delete(contextId);
    if (ctx) {
      clearTimeout(ctx.timeoutHandle);
      onSpeakEnd?.(contextId);
      ctx.resolve();
    }
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ context_id: contextId, cancel: true }));
  }

  function close() {
    ws.close();
  }

  return { speak, cancel, close };
}

module.exports = { openTtsSession };
