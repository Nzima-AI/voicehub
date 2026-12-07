const RATE = 8000;
const FRAME = 160;
const BUFFER = 480;
const ECHO_WINDOW = 2048;

function encodeMulaw(sample) {
  const pcm = Math.round(Math.max(-1, Math.min(1, sample)) * 32767);
  const sign = pcm < 0 ? 0x80 : 0;
  const magnitude = Math.min(32635, Math.abs(pcm)) + 132;
  let exponent = 7;
  for (let mask = 0x4000; exponent > 0 && !(magnitude & mask); mask >>= 1) exponent--;
  return ~(sign | (exponent << 4) | ((magnitude >> (exponent + 3)) & 0xf)) & 0xff;
}

class VoicePreviewAudio extends AudioWorkletProcessor {
  constructor() {
    super();
    this.queue = [];
    this.queued = 0;
    this.offset = 0;
    this.phase = 0;
    this.previous = 0;
    this.current = 0;
    this.playing = false;
    this.wait = 0;
    this.reference = new Float32Array(ECHO_WINDOW);
    this.referenceIndex = 0;
    this.sincePlayback = ECHO_WINDOW;
    this.mic = new Float32Array(FRAME);
    this.micOffset = 0;
    this.micSum = 0;
    this.micCount = 0;
    this.previousCandidate = null;
    this.voiceConfirmed = false;
    this.port.onmessage = ({ data }) => {
      if (data.type === 'audio') {
        this.queue.push({ samples: data.samples });
        this.queued += data.samples.length;
      } else if (data.type === 'mark') {
        this.queue.push({ name: data.name });
      } else if (data.type === 'clear') {
        this.queue = [];
        this.queued = this.offset = this.wait = 0;
        this.current = this.previous = 0;
        this.playing = false;
      }
    };
  }

  readSample() {
    while (this.queue[0]?.name !== undefined) {
      this.port.postMessage({ type: 'mark', name: this.queue.shift().name });
    }
    if (!this.playing && this.queued) {
      if (this.queued < BUFFER && ++this.wait < BUFFER) return 0;
      this.playing = true;
      this.wait = 0;
      this.port.postMessage({ type: 'audio-start' });
    }
    if (!this.queued) {
      this.playing = false;
      return 0;
    }
    const samples = this.queue[0].samples;
    const value = samples[this.offset++];
    if (this.offset === samples.length) {
      this.queue.shift();
      this.offset = 0;
    }
    this.queued--;
    this.sincePlayback = 0;
    return value;
  }

  resemblesPlayback(energy) {
    // Compare recent speaker output with the microphone across acoustic delays.
    // Sampling every fourth point keeps this off the expensive per-sample path.
    const points = FRAME / 4;
    let micSum = 0;
    for (let i = 0; i < FRAME; i += 4) micSum += this.mic[i];
    const micVariance = energy - micSum * micSum / points;
    if (micVariance < 0.0001) return true;
    for (let delay = 0; delay <= ECHO_WINDOW - FRAME; delay++) {
      const start = this.referenceIndex - FRAME - delay;
      let dot = 0;
      let referenceSum = 0;
      let referenceEnergy = 0;
      for (let i = 0; i < FRAME; i += 4) {
        const value = this.reference[(start + i) & (ECHO_WINDOW - 1)];
        dot += this.mic[i] * value;
        referenceSum += value;
        referenceEnergy += value * value;
      }
      const referenceVariance = referenceEnergy - referenceSum * referenceSum / points;
      const covariance = dot - micSum * referenceSum / points;
      if (referenceVariance > 0.0001 && covariance * covariance > 0.49 * micVariance * referenceVariance) return true;
    }
    return false;
  }

  sendMic() {
    const frame = Uint8Array.from(this.mic, encodeMulaw);
    if (this.sincePlayback < ECHO_WINDOW) {
      let energy = 0;
      for (let i = 0; i < FRAME; i += 4) energy += this.mic[i] * this.mic[i];
      const isVoice = energy > 0.006 && !this.resemblesPlayback(energy);
      if (!isVoice) {
        this.previousCandidate = null;
        this.voiceConfirmed = false;
        frame.fill(255);
      } else if (!this.voiceConfirmed) {
        if (!this.previousCandidate) {
          this.previousCandidate = frame;
          const silence = new Uint8Array(FRAME).fill(255);
          this.port.postMessage({ type: 'mic', frame: silence.buffer }, [silence.buffer]);
          return;
        }
        const previous = this.previousCandidate;
        this.previousCandidate = null;
        this.voiceConfirmed = true;
        this.port.postMessage({ type: 'mic', frame: previous.buffer }, [previous.buffer]);
      }
    } else {
      this.previousCandidate = null;
      this.voiceConfirmed = false;
    }
    this.port.postMessage({ type: 'mic', frame: frame.buffer }, [frame.buffer]);
  }

  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    const output = outputs[0][0];
    for (let i = 0; i < output.length; i++) {
      output[i] = this.previous + (this.current - this.previous) * this.phase / sampleRate;
      this.micSum += input?.[i] ?? 0;
      this.micCount++;
      this.phase += RATE;
      if (this.phase < sampleRate) continue;
      this.phase -= sampleRate;
      this.reference[this.referenceIndex++ & (ECHO_WINDOW - 1)] = this.current;
      this.sincePlayback++;
      this.previous = this.current;
      this.current = this.readSample();
      this.mic[this.micOffset++] = this.micSum / this.micCount;
      this.micSum = this.micCount = 0;
      if (this.micOffset === FRAME) {
        this.sendMic();
        this.micOffset = 0;
      }
    }
    return true;
  }
}

registerProcessor('voice-preview-audio', VoicePreviewAudio);
