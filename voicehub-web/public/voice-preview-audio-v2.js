const PLAYBACK_RATE = 8000;
const MIC_RATE = 16000;
const FRAME = 320;
const BUFFER = 480;
const ECHO_WINDOW = 2048;
const SPEECH_HOLD_FRAMES = 15;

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
    this.micPhase = 0;
    this.micSum = 0;
    this.micCount = 0;
    this.previousCandidate = null;
    this.speechHold = 0;
    this.roomTone = false;
    this.roomGain = 0;
    this.roomLow = 0;
    this.roomFloor = 0;
    this.roomSmoothing = 1 - Math.exp(-1 / (sampleRate * 0.08));
    this.roomLowpass = 1 - Math.exp(-2 * Math.PI * 720 / sampleRate);
    this.roomHighpass = 1 - Math.exp(-2 * Math.PI * 65 / sampleRate);
    this.port.onmessage = ({ data }) => {
      if (data.type === 'audio') {
        this.queue.push({ samples: data.samples, caption: data.caption });
        this.queued += data.samples.length;
      } else if (data.type === 'mark') {
        this.queue.push({ name: data.name });
      } else if (data.type === 'clear') {
        this.queue = [];
        this.queued = this.offset = this.wait = 0;
        this.current = this.previous = 0;
        this.playing = false;
      } else if (data.type === 'room-tone') {
        this.roomTone = data.enabled === true;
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
    const { samples, caption } = this.queue[0];
    if (!this.offset && caption) this.port.postMessage({ type: 'caption', text: caption });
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
    const points = FRAME / 8;
    let micSum = 0;
    for (let i = 0; i < FRAME; i += 8) micSum += this.mic[i];
    const micVariance = energy - micSum * micSum / points;
    if (micVariance < 0.0001) return true;
    for (let delay = 0; delay <= ECHO_WINDOW - FRAME / 2; delay++) {
      const start = this.referenceIndex - FRAME / 2 - delay;
      let dot = 0;
      let referenceSum = 0;
      let referenceEnergy = 0;
      for (let i = 0; i < FRAME; i += 8) {
        const value = this.reference[(start + i / 2) & (ECHO_WINDOW - 1)];
        dot += this.mic[i] * value;
        referenceSum += value;
        referenceEnergy += value * value;
      }
      const referenceVariance = referenceEnergy - referenceSum * referenceSum / points;
      const covariance = dot - micSum * referenceSum / points;
      if (referenceVariance > 0.0001 &&
          Math.abs(covariance) <= 1.4 * referenceVariance &&
          covariance * covariance > 0.49 * micVariance * referenceVariance) return true;
    }
    return false;
  }

  sendMic() {
    const frame = new ArrayBuffer(FRAME * 2);
    const pcm = new DataView(frame);
    for (let i = 0; i < FRAME; i++) {
      const normalized = Math.max(-1, Math.min(1, this.mic[i]));
      pcm.setInt16(i * 2, Math.round(normalized * 32767), true);
    }
    if (this.sincePlayback < ECHO_WINDOW) {
      let energy = 0;
      for (let i = 0; i < FRAME; i += 8) energy += this.mic[i] * this.mic[i];
      const distinctVoice = energy > 0.006 && !this.resemblesPlayback(energy);
      if (this.speechHold) {
        // Preserve soft consonants and pauses after the caller takes the turn.
        this.speechHold = distinctVoice ? SPEECH_HOLD_FRAMES : this.speechHold - 1;
      } else if (distinctVoice && !this.previousCandidate) {
        this.previousCandidate = frame;
        return;
      } else {
        const previous = this.previousCandidate;
        this.previousCandidate = null;
        if (distinctVoice && previous) {
          this.speechHold = SPEECH_HOLD_FRAMES;
          this.port.postMessage({ type: 'mic', frame: previous }, [previous]);
        } else {
          new Uint8Array(frame).fill(0);
          if (previous) {
            new Uint8Array(previous).fill(0);
            this.port.postMessage({ type: 'mic', frame: previous }, [previous]);
          }
        }
      }
    } else {
      if (this.previousCandidate) {
        const previous = this.previousCandidate;
        this.port.postMessage({ type: 'mic', frame: previous }, [previous]);
      }
      this.previousCandidate = null;
      this.speechHold = 0;
    }
    this.port.postMessage({ type: 'mic', frame }, [frame]);
  }

  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    const output = outputs[0][0];
    for (let i = 0; i < output.length; i++) {
      const speech = this.previous + (this.current - this.previous) * this.phase / sampleRate;
      const roomTarget = this.roomTone ? (this.playing ? 0.014 : 0.034) : 0;
      this.roomGain += (roomTarget - this.roomGain) * this.roomSmoothing;
      let room = 0;
      if (this.roomGain > 0.00001) {
        // A softly filtered, non-looping room tone. This stays on the output leg.
        this.roomLow += (Math.random() * 2 - 1 - this.roomLow) * this.roomLowpass;
        this.roomFloor += (this.roomLow - this.roomFloor) * this.roomHighpass;
        room = (this.roomLow - this.roomFloor) * this.roomGain;
      }
      output[i] = room ? Math.max(-1, Math.min(1, speech + room)) : speech;
      this.micSum += input?.[i] ?? 0;
      this.micCount++;
      this.phase += PLAYBACK_RATE;
      if (this.phase >= sampleRate) {
        this.phase -= sampleRate;
        this.reference[this.referenceIndex++ & (ECHO_WINDOW - 1)] = this.current;
        this.sincePlayback++;
        this.previous = this.current;
        this.current = this.readSample();
      }
      this.micPhase += MIC_RATE;
      if (this.micPhase < sampleRate) continue;
      this.micPhase -= sampleRate;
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
