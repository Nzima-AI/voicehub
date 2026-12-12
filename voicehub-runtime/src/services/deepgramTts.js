const WebSocket = require('ws');
const { v4: uuid } = require('uuid');
const config = require('../config');
const logger = require('../lib/logger');
const metrics = require('../lib/metrics');
const { toTwilioFrames } = require('./audioUtils');

const SPEAK_TIMEOUT_MS = 10_000;
const FIRST_AUDIO_TIMEOUT_MS = 3500;
const CLEAR_TIMEOUT_MS = 1500;
const MAX_TEXT = 2000;

function openTtsSession({ voiceId, speed, onAudioFrames, onSpeakStart, onSpeakEnd }) {
  const model = voiceId && /^aura-/.test(voiceId) ? voiceId : config.deepgram.ttsModel;
  const url = `wss://api.deepgram.com/v1/speak?model=${encodeURIComponent(model)}&encoding=mulaw&sample_rate=8000`;
  let connection;
  let phrase;
  let chain = Promise.resolve();
  let closed = false;
  let useSpeed = /^aura-2-/.test(model) && Number.isFinite(speed) && speed >= 0.7 && speed <= 1.5;

  function finish(state, error) {
    const request = state.request;
    if (!request) return;
    state.request = null;
    clearTimeout(request.firstAudioTimer);
    clearTimeout(request.timeout);
    if (error) request.reject(error);
    else request.resolve();
  }

  function finishClear(state, error) {
    const clear = state.clear;
    if (!clear) return;
    state.clear = null;
    clearTimeout(clear.timeout);
    clear.resolve(error);
  }

  function retire(state) {
    if (connection === state) connection = null;
    state.ws.terminate();
  }

  function connect() {
    const ws = new WebSocket(useSpeed ? `${url}&speed=${speed}` : url, {
      headers: { Authorization: `Token ${config.deepgram.apiKey}` },
      handshakeTimeout: FIRST_AUDIO_TIMEOUT_MS,
    });
    const state = { ws, request: null, clear: null, opened: false };
    state.ready = new Promise((resolve) => {
      ws.once('open', () => { state.opened = true; resolve(); });
      ws.once('error', resolve);
      ws.once('close', (code) => resolve(new Error(`Deepgram TTS closed before opening (${code})`)));
    });

    ws.on('message', (data, binary) => {
      if (binary) {
        const request = state.request;
        if (request && !state.clear && !request.phrase.cancelled && data.length) {
          request.phrase.hasAudio = true;
          clearTimeout(request.firstAudioTimer);
          onAudioFrames?.(toTwilioFrames(Buffer.from(data)), request.phrase.id);
        }
        return;
      }
      let message;
      try { message = JSON.parse(data.toString()); } catch { return; }
      if (message.type === 'Cleared') {
        finishClear(state);
      } else if (message.type === 'Flushed' && state.request && !state.clear) {
        finish(state, state.request.phrase.hasAudio ? undefined : new Error('Deepgram finished without returning audio'));
      } else if (message.type === 'Warning') {
        logger.warn({ msg: message }, 'Deepgram TTS warning');
      } else if (message.type === 'Error' || message.err_code) {
        metrics.incCounter('voicehub_deepgram_tts_error_total');
        finish(state, new Error(message.description || message.err_msg || 'Deepgram TTS error'));
      }
    });

    ws.on('error', (err) => {
      logger.debug({ err }, 'Deepgram TTS socket error');
      finishClear(state, err);
      finish(state, err);
    });
    ws.on('close', (code, reason) => {
      if (connection === state) connection = null;
      logger.debug({ code, reason: reason?.toString() }, 'Deepgram TTS socket closed');
      const error = new Error(`Deepgram TTS socket closed (${code})`);
      finishClear(state, error);
      finish(state, error);
    });
    return state;
  }

  async function play(state, active, text) {
    const openError = await state.ready;
    if (closed || active.cancelled) return;
    if (openError) throw openError;
    if (state.clear) {
      const error = await state.clear.done;
      if (closed || active.cancelled) return;
      if (error) throw error;
    }
    if (state.ws.readyState !== WebSocket.OPEN) throw new Error('Deepgram TTS socket closed before synthesis');

    await new Promise((resolve, reject) => {
      const timeout = (message) => {
        metrics.incCounter('voicehub_deepgram_tts_timeout_total');
        finish(state, new Error(message));
      };
      state.request = {
        phrase: active, resolve, reject,
        firstAudioTimer: setTimeout(() => timeout('Deepgram did not return audio in time'), FIRST_AUDIO_TIMEOUT_MS),
        timeout: setTimeout(() => timeout('Deepgram did not finish synthesis in time'), SPEAK_TIMEOUT_MS),
      };
      state.ws.send(JSON.stringify({ type: 'Speak', text }));
      state.ws.send(JSON.stringify({ type: 'Flush' }));
    });
  }

  function speak(text) {
    const run = async () => {
      if (closed) return;
      const active = phrase = { id: uuid(), hasAudio: false, cancelled: false };
      onSpeakStart?.(active.id, text);
      try {
        for (let attempt = 0; attempt < 2; attempt++) {
          const state = connection ??= connect();
          try {
            await play(state, active, text.slice(0, MAX_TEXT));
            return;
          } catch (err) {
            retire(state);
            if (closed || active.cancelled) return;
            // A partial phrase may already have reached the listener.
            if (active.hasAudio || attempt === 1) throw err;
            if (!state.opened) useSpeed = false;
            logger.info({ err }, 'Retrying Deepgram synthesis on a fresh connection');
          }
        }
      } finally {
        phrase = null;
        onSpeakEnd?.(active.id);
      }
    };
    const next = chain.then(run);
    chain = next.catch(() => {});
    return next;
  }

  function cancel(id) {
    if (!phrase || (id && phrase.id !== id)) return;
    phrase.cancelled = true;
    const state = connection;
    if (state?.request?.phrase !== phrase) return;
    if (state.ws.readyState === WebSocket.OPEN) {
      let resolve;
      const done = new Promise((complete) => { resolve = complete; });
      state.clear = { done, resolve, timeout: setTimeout(() => {
        finishClear(state, new Error('Deepgram did not acknowledge the interruption'));
        retire(state);
      }, CLEAR_TIMEOUT_MS) };
      state.ws.send(JSON.stringify({ type: 'Clear' }));
    }
    finish(state);
  }

  function close() {
    closed = true;
    if (phrase) phrase.cancelled = true;
    const state = connection;
    connection = null;
    if (!state) return;
    finish(state);
    finishClear(state);
    if (state.ws.readyState === WebSocket.OPEN) state.ws.send(JSON.stringify({ type: 'Close' }));
    state.ws.close();
  }

  connection = connect();
  return { speak, cancel, close };
}

module.exports = { openTtsSession };
