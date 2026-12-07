const { createClient, LiveTranscriptionEvents } = require('@deepgram/sdk');
const config = require('../config');
const logger = require('../lib/logger');

// Created on first call: the SDK throws without a key, which would stop the
// whole service (and its health check) from starting before keys are set.
let client = null;
const deepgram = () => (client ??= createClient(config.deepgram.apiKey));

/**
 * Opens one Deepgram live-transcription socket for the lifetime of a call.
 * Twilio's raw mu-law/8kHz frames are fed straight in — no decoding needed.
 *
 * onFinal(text)       — a completed utterance, ready to hand to the LLM
 * onInterim(text)     — partial text, used only to detect "caller started talking"
 *                        so we can barge-in and cut off TTS playback
 * onUtteranceStart()   — Deepgram's endpointing signal that the caller began speaking;
 *                        this is the actual barge-in trigger, fired before final text exists
 */
function openSttStream({
  onFinal, onInterim, onUtteranceStart, onError, onMetadata,
  endpointing = 300, encoding = 'mulaw', sampleRate = 8000, model = config.deepgram.model,
}) {
  const connection = deepgram().listen.live({
    model,
    language: 'en',
    encoding,
    sample_rate: sampleRate,
    channels: 1,
    interim_results: true,
    endpointing, // ms of silence before Deepgram calls an utterance "final"
    utterance_end_ms: 1000,
    vad_events: true, // emits UtteranceStart/SpeechStarted for fast barge-in detection
    smart_format: true,
  });

  connection.on(LiveTranscriptionEvents.Open, () => {
    logger.debug('Deepgram STT socket open');
  });

  // `is_final` only means "this segment's text won't change" — a single
  // sentence with a short pause arrives as several final segments. Treating
  // each as a turn would fire overlapping LLM replies mid-sentence, so
  // segments accumulate until Deepgram signals the caller actually stopped
  // talking (`speech_final` via endpointing, or UtteranceEnd as the backstop
  // for noisy lines where endpointing never triggers).
  let finalSegments = [];
  const flushUtterance = (data) => {
    const text = finalSegments.join(' ').trim();
    finalSegments = [];
    if (text) onFinal?.(text, data);
  };

  connection.on(LiveTranscriptionEvents.Transcript, (data) => {
    const alt = data?.channel?.alternatives?.[0];
    if (!alt) return;
    const text = alt.transcript?.trim();
    if (data.is_final) {
      if (text) finalSegments.push(text);
      if (data.speech_final) flushUtterance(data);
    } else if (text) {
      onInterim?.(text, data);
    }
  });

  connection.on(LiveTranscriptionEvents.UtteranceEnd, (data) => {
    flushUtterance(data);
    onMetadata?.({ type: 'utterance_end', data });
  });

  connection.on(LiveTranscriptionEvents.SpeechStarted, () => {
    onUtteranceStart?.();
  });

  connection.on(LiveTranscriptionEvents.Error, (err) => {
    logger.error({ err }, 'Deepgram STT error');
    onError?.(err);
  });

  connection.on(LiveTranscriptionEvents.Close, () => {
    logger.debug('Deepgram STT socket closed');
  });

  return {
    sendAudio(mulawChunk) {
      connection.send(mulawChunk);
    },
    close() {
      connection.requestClose();
    },
  };
}

module.exports = { openSttStream };
