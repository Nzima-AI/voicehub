/**
 * Twilio Media Streams send/expect 8kHz, 8-bit mu-law (G.711) audio, base64-encoded,
 * in 20ms frames (160 bytes). Deepgram's streaming STT accepts mu-law directly
 * (encoding: 'mulaw', sample_rate: 8000) so no decode is needed on the STT leg.
 *
 * On the TTS leg, ask Cartesia for raw 8kHz mu-law output directly when its API
 * supports it (cheapest, zero conversion). This module is the fallback path for
 * providers that only return 16-bit PCM — it encodes PCM16 -> mu-law so audio can
 * still be dropped straight into a Twilio <Stream> "media" payload.
 */

const MULAW_BIAS = 0x84;
const MULAW_CLIP = 32635;

function linearToMulawSample(sample) {
  let sign = (sample >> 8) & 0x80;
  if (sign !== 0) sample = -sample;
  if (sample > MULAW_CLIP) sample = MULAW_CLIP;
  sample += MULAW_BIAS;

  let exponent = 7;
  for (let expMask = 0x4000; (sample & expMask) === 0 && exponent > 0; expMask >>= 1) {
    exponent--;
  }
  const mantissa = (sample >> (exponent + 3)) & 0x0f;
  const mulawByte = ~(sign | (exponent << 4) | mantissa) & 0xff;
  return mulawByte;
}

/** Encode a PCM16LE Buffer into a mu-law Buffer (half the length). */
function pcm16ToMulaw(pcm16Buffer) {
  const sampleCount = pcm16Buffer.length / 2;
  const out = Buffer.alloc(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const sample = pcm16Buffer.readInt16LE(i * 2);
    out[i] = linearToMulawSample(sample);
  }
  return out;
}

/** Very small linear resampler for cases where a TTS provider only offers 16kHz/24kHz PCM. */
function resamplePcm16(pcm16Buffer, fromRate, toRate) {
  if (fromRate === toRate) return pcm16Buffer;
  const ratio = fromRate / toRate;
  const inSamples = pcm16Buffer.length / 2;
  const outSamples = Math.floor(inSamples / ratio);
  const out = Buffer.alloc(outSamples * 2);
  for (let i = 0; i < outSamples; i++) {
    const srcIndex = Math.floor(i * ratio);
    const sample = pcm16Buffer.readInt16LE(Math.min(srcIndex, inSamples - 1) * 2);
    out.writeInt16LE(sample, i * 2);
  }
  return out;
}

/** Chunk a mu-law buffer into Twilio's expected 20ms (160-byte) frames, base64-encoded. */
function toTwilioFrames(mulawBuffer, frameBytes = 160) {
  const frames = [];
  for (let offset = 0; offset < mulawBuffer.length; offset += frameBytes) {
    const slice = mulawBuffer.subarray(offset, offset + frameBytes);
    frames.push(slice.toString('base64'));
  }
  return frames;
}

module.exports = { pcm16ToMulaw, resamplePcm16, toTwilioFrames };
