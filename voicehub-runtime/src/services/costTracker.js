const config = require('../config');

/**
 * Tracks elapsed active-talk seconds per leg (STT/LLM/TTS) for one call and
 * produces a ZAR cost breakdown identical in shape to the pitch deck's
 * "Financial & Operating Economics" slide (~R0.27/min blended + platform markup).
 */
class CallCostTracker {
  constructor(callSid) {
    this.callSid = callSid;
    this.sttSeconds = 0;
    this.llmSeconds = 0; // approximated from generation time, not wall-clock call time
    this.ttsSeconds = 0;
    this.startedAt = Date.now();
  }

  addSttSeconds(sec) { this.sttSeconds += sec; }
  addLlmSeconds(sec) { this.llmSeconds += sec; }
  addTtsSeconds(sec) { this.ttsSeconds += sec; }

  breakdown() {
    const stt = (this.sttSeconds / 60) * config.rates.sttPerMin;
    const llm = (this.llmSeconds / 60) * config.rates.llmPerMin;
    const tts = (this.ttsSeconds / 60) * config.rates.ttsPerMin;
    const totalMinutes = (Date.now() - this.startedAt) / 60000;
    const platformFee = totalMinutes * config.rates.platformMarkupPerMin;
    const providerCost = stt + llm + tts;

    return {
      call_sid: this.callSid,
      duration_minutes: Number(totalMinutes.toFixed(3)),
      provider_cost_zar: Number(providerCost.toFixed(4)),
      platform_fee_zar: Number(platformFee.toFixed(4)),
      total_cost_zar: Number((providerCost + platformFee).toFixed(4)),
      breakdown_zar: {
        stt: Number(stt.toFixed(4)),
        llm: Number(llm.toFixed(4)),
        tts: Number(tts.toFixed(4)),
        platform_fee: Number(platformFee.toFixed(4)),
      },
    };
  }
}

module.exports = { CallCostTracker };
