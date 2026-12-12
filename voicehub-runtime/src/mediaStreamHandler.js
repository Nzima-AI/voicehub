const twilio = require('twilio');
const config = require('./config');
const logger = require('./lib/logger');
const metrics = require('./lib/metrics');
const { openSttStream } = require('./services/deepgramStt');
const { ConversationSession } = require('./services/llmEngine');
const cartesiaTts = require('./services/cartesiaTts');
const deepgramTts = require('./services/deepgramTts');
const { CallCostTracker } = require('./services/costTracker');
const controlPlaneClient = require('./services/controlPlaneClient');

// Created on first use: the SDK throws without credentials, which would stop the service starting.
let twilioRest = null;
const twilioClient = () => (twilioRest ??= twilio(config.twilio.accountSid, config.twilio.authToken));

const FILLER_PHRASES = [
  'Let me check that for you.',
  'One moment, pulling that up now.',
  'Okay, give me just a second.',
];

const normalizeSpeech = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * One instance per live phone call. Owns the Twilio WS connection and every
 * downstream service socket (STT/LLM/TTS) for that call's lifetime.
 */
class CallSession {
  constructor(twilioWs, { preview = false, handsFree = false, widebandMic = false, telephony = 'twilio' } = {}) {
    this.twilioWs = twilioWs;
    this.preview = preview;
    this.handsFree = handsFree;
    this.widebandMic = widebandMic;
    this.telephony = telephony;
    this.streamSid = null;
    this.callSid = null;
    this.agentConfig = null;
    this.costTracker = null;
    this.stt = null;
    this.tts = null;
    this.llm = null;
    this.currentSpeechContextId = null; // lets barge-in cancel the exact in-flight TTS phrase
    this.pendingPlaybackMarks = new Set();
    this.previewSpoken = [];
    this.nextPlaybackMark = 0;
    this.transcript = [];
    this.escalated = false;
    this.campaignLeadId = null; // set on outbound campaign calls only — see onStart
    // Caller turns run one at a time (turnQueue); turnId bumps on barge-in
    // so the in-flight reply knows to stop speaking and stop generating.
    this.turnQueue = Promise.resolve();
    this.turnId = 0;
    this.ended = false;
  }

  async handleEvent(msg) {
    switch (msg.event) {
      case 'connected':
        logger.debug('Twilio media stream connected');
        break;
      case 'start':
        await this.onStart(msg.start);
        break;
      case 'media':
        this.stt?.sendAudio(Buffer.from(msg.media.payload, 'base64'));
        break;
      case 'stop':
        await this.onStop();
        break;
      case 'mark':
        if (this.pendingPlaybackMarks.delete(msg.mark?.name) && this.preview && !this.pendingPlaybackMarks.size) {
          this.previewMicResumeAt = Date.now() + 150;
        }
        break;
      default:
        break;
    }
  }

  async onStart(startPayload, expectedAccountId) {
    this.streamSid = startPayload.streamSid;
    this.callSid = startPayload.callSid;
    // For BOTH directions, "to" is set by twilioRoutes.js to be the business
    // number — inbound because that's literally who was dialled, outbound
    // because the lead's personal number obviously isn't in the PhoneNumber
    // table, so resolution always keys off the tenant's own number.
    const toNumber = startPayload.customParameters?.to || startPayload.customParameters?.To;
    const direction = startPayload.customParameters?.direction || 'inbound';
    this.campaignLeadId = startPayload.customParameters?.campaign_lead_id || null;
    // who placed the call and who received it, for the call record: on an
    // outbound call the business number dials the lead ("from" is the lead there)
    const otherParty = startPayload.customParameters?.from || startPayload.customParameters?.From || null;
    this.fromNumber = direction === 'outbound' ? toNumber : otherParty;
    this.toNumber = direction === 'outbound' ? otherParty : toNumber;

    logger.info({ callSid: this.callSid, toNumber, direction }, 'Call started — resolving agent config');
    this.costTracker = new CallCostTracker(this.callSid);

    try {
      const agent = await controlPlaneClient.getAgentConfigForNumber(toNumber, direction, this.campaignLeadId);
      if (expectedAccountId && agent.account_id !== expectedAccountId) return this.hangUp();
      this.agentConfig = agent;
    } catch (err) {
      logger.error({ err }, 'Could not resolve agent config — aborting call gracefully');
      return this.hangUp();
    }

    if (this.ended) return;
    if (this.telephony === 'twilio' && this.agentConfig.record_calls) this.startRecording();
    await this.startConversation();
  }

  async startPreview(id, agentConfig) {
    this.streamSid = id;
    this.agentConfig = agentConfig;
    this.costTracker = new CallCostTracker(id);
    await this.startConversation();
  }

  async startConversation() {
    this.llm = new ConversationSession({
      systemPrompt: this.agentConfig.system_prompt,
      tools: this.agentConfig.tools || [],
      toolExecutor: (name, args) => this.executeTool(name, args),
      knowledgeBaseContext: this.agentConfig.knowledge_base_context || '',
      llm: this.agentConfig.llm,
      preview: this.preview,
    });

    // Deepgram's voices by default (same key as speech-to-text, no monthly plan); Cartesia when chosen and keyed
    const ttsModule = config.ttsProvider === 'cartesia' && config.cartesia.apiKey ? cartesiaTts : deepgramTts;
    this.tts = ttsModule.openTtsSession({
      voiceId: this.agentConfig.tts?.voice_id,
      speed: this.preview ? 0.9 : undefined,
      onAudioFrames: (frames, contextId) => {
        const caption = this.previewCaption;
        if (frames.length && caption && caption.contextId === contextId) {
          this.sendPreviewEvent('agent', { text: caption.text });
          this.previewCaption = null;
        }
        this.sendAudioFrames(frames);
      },
      onSpeakStart: (contextId, text) => {
        this.currentSpeechContextId = contextId;
        if (this.preview && text) {
          this.previewCaption = { contextId, text };
          this.previewSpoken.push(normalizeSpeech(text));
          if (this.previewSpoken.length > 3) this.previewSpoken.shift();
        }
      },
      onSpeakEnd: (contextId) => {
        if (this.currentSpeechContextId === contextId) this.currentSpeechContextId = null;
        if (this.previewCaption?.contextId === contextId) this.previewCaption = null;
      },
      onError: (err) => this.providerError(err, 'Voice synthesis'),
    });

    this.stt = openSttStream({
      ...(this.preview && { model: 'nova-3' }),
      ...(this.widebandMic && { encoding: 'linear16', sampleRate: 16000 }),
      onUtteranceStart: () => {
        this.lastCallerAt = Date.now();
        if (!this.preview) this.handleBargeIn();
      },
      onInterim: this.handsFree ? (text) => {
        const words = normalizeSpeech(text);
        if ((words.includes(' ') || /^(stop|wait|pause)$/.test(words)) && !this.isPreviewEcho(words)) {
          this.handleBargeIn();
        }
      } : undefined,
      onFinal: (text) => {
        if (this.handsFree && this.isPreviewEcho(normalizeSpeech(text))) return;
        if (this.handsFree) this.handleBargeIn();
        this.lastCallerAt = Date.now();
        this.sendPreviewEvent('caller', { text });
        this.turnQueue = this.turnQueue
          .then(() => this.handleUserUtterance(text))
          .catch((err) => logger.error({ err, callSid: this.callSid }, 'Turn failed'));
      },
      onError: (err) => this.providerError(err, 'Speech recognition'),
    });

    if (!this.preview) this.startCallLimits();
    if (this.agentConfig.first_message) {
      await this.speak(this.agentConfig.first_message);
    }
  }

  isPreviewEcho(words) {
    if (!words) return true;
    if (!this.pendingPlaybackMarks.size && Date.now() > (this.botAudioUntil || 0) + 500) return false;
    return this.previewSpoken.some((phrase) =>
      ` ${phrase} `.includes(` ${words} `) ||
      (words.includes(' ') && phrase.replaceAll(' ', '').includes(words.replaceAll(' ', '')))
    );
  }

  sendPreviewEvent(event, data = {}) {
    if (this.preview && !this.ended && this.twilioWs.readyState === 1) {
      this.twilioWs.send(JSON.stringify({ event, ...data }));
    }
  }

  providerError(err, provider) {
    logger.error({ err }, `${provider} error`);
    this.sendPreviewEvent('preview_error', {
      message: provider === 'Voice synthesis'
        ? 'Audio failed for this reply. Try speaking again.'
        : `${provider} failed. Try starting a new preview.`,
      provider,
    });
  }

  /**
   * Every second of a call costs speech-to-text, so dead air and endless
   * calls are cut short: after a stretch of silence the agent asks once if
   * the caller is still there, then says goodbye and hangs up; and a call
   * ends politely at the maximum length.
   */
  startCallLimits() {
    this.lastCallerAt = Date.now();
    const { silencePromptMs, silenceHangupMs, maxMinutes } = config.call;
    const startedAt = Date.now();
    let prompted = false;
    this.limitTimer = setInterval(() => {
      if (this.ended || this.escalated || this.closing) return;
      const now = Date.now();
      if (maxMinutes > 0 && now - startedAt > maxMinutes * 60_000) {
        return this.endCall('We’ve reached the time limit for this call. Thank you for calling, goodbye.', 'max_duration');
      }
      if (this.currentSpeechContextId || now < this.botAudioUntil) return;
      const quietFor = now - Math.max(this.lastCallerAt, this.botAudioUntil || 0);
      if (quietFor > silenceHangupMs && prompted) {
        return this.endCall('It sounds like we’ve lost you. Please call again any time, goodbye.', 'silence');
      }
      if (quietFor > silencePromptMs && !prompted) {
        prompted = true;
        this.speak('Are you still there?');
      }
      if (now - this.lastCallerAt < silencePromptMs) prompted = false;
    }, 2000);
  }

  /** Says a last line, waits for it to finish playing, then hangs up. */
  async endCall(line, reason) {
    if (this.closing) return;
    this.closing = true;
    logger.info({ callSid: this.callSid, reason }, 'Ending call');
    metrics.incCounter('voicehub_calls_ended_by_limit_total', { reason });
    await this.speak(line);
    const wait = Math.max(0, (this.botAudioUntil || 0) - Date.now()) + 500;
    setTimeout(() => this.hangUp(), wait);
  }

  /** Caller started talking while the bot was mid-sentence — stop immediately. */
  handleBargeIn() {
    if (this.ended || (!this.currentSpeechContextId && this.pendingPlaybackMarks.size === 0)) return;
    this.turnId++;
    logger.debug({ callSid: this.callSid }, 'Barge-in detected — clearing playback');
    if (this.twilioWs.readyState === 1 /* OPEN */) {
      this.twilioWs.send(JSON.stringify({ event: 'clear', streamSid: this.streamSid }));
    }
    this.pendingPlaybackMarks.clear();
    this.botAudioUntil = Date.now();
    if (this.currentSpeechContextId) this.tts?.cancel(this.currentSpeechContextId);
  }

  async handleUserUtterance(text) {
    if (this.ended) return;
    this.transcript.push({ role: 'user', text, t: Date.now() });
    if (!this.preview) logger.info({ callSid: this.callSid, text }, 'User said');

    if (this.checkEscalationTrigger(text)) {
      return this.escalateToHuman(text);
    }

    this.llm.addUserTurn(text);
    const llmStart = Date.now();
    const turnId = ++this.turnId;
    const isCancelled = () => this.ended || this.turnId !== turnId;

    await this.llm.generateReply({
      isCancelled,
      onToolStart: async () => {
        // Mask tool-call latency with a short filler line, same as the
        // pitch deck's "filler audio while masking DB query latency" phase.
        if (isCancelled() || this.preview) return;
        const filler = FILLER_PHRASES[Math.floor(Math.random() * FILLER_PHRASES.length)];
        await this.speak(filler);
      },
      onSentence: async (sentence) => {
        if (isCancelled()) return;
        this.transcript.push({ role: 'assistant', text: sentence, t: Date.now() });
        await this.speak(sentence);
      },
      onDone: () => {
        this.costTracker.addLlmSeconds((Date.now() - llmStart) / 1000);
      },
      onError: (err) => this.providerError(err, 'Agent response'),
    });

    // handoff_to_human ran during this turn — transfer only after the model
    // has finished speaking, so the caller hears its goodbye line first.
    if (this.pendingHandoffReason && !isCancelled()) {
      const reason = this.pendingHandoffReason;
      this.pendingHandoffReason = null;
      await this.escalateToHuman(reason);
    }
  }

  async speak(text) {
    if (!text?.trim() || !this.tts || this.ended) return;
    const ttsStart = Date.now();
    try {
      await this.tts.speak(text);
    } catch (err) {
      // One failed phrase shouldn't kill the whole turn (or, for the
      // greeting, the whole call) — log it and carry on.
      this.providerError(err, 'Voice synthesis');
    } finally {
      this.costTracker.addTtsSeconds((Date.now() - ttsStart) / 1000);
    }
  }

  sendAudioFrames(frames) {
    if (this.ended || this.twilioWs.readyState !== 1 /* OPEN */ || !frames.length) return;
    // each frame is 20ms of audio: track when the caller will have heard it all
    this.botAudioUntil = Math.max(Date.now(), this.botAudioUntil || 0) + frames.length * 20;
    for (const payload of frames) {
      this.twilioWs.send(JSON.stringify({
        event: 'media',
        streamSid: this.streamSid,
        media: { payload },
      }));
    }
    // The TTS provider can finish while Twilio still has buffered audio.
    const name = String(++this.nextPlaybackMark);
    this.pendingPlaybackMarks.add(name);
    this.twilioWs.send(JSON.stringify({ event: 'mark', streamSid: this.streamSid, mark: { name } }));
  }

  checkEscalationTrigger(text) {
    const phrases = this.agentConfig?.escalation?.trigger_phrases || [];
    const lower = text.toLowerCase();
    return phrases.some((p) => lower.includes(p.toLowerCase()));
  }

  /** Warm transfer: generate a context summary, screen-pop to CRM, then SIP REFER. */
  async escalateToHuman(triggerText) {
    if (this.escalated) return;
    this.escalated = true;
    logger.info({ callSid: this.callSid }, 'Escalating to human agent');

    const summary = `Caller said: "${triggerText}". Conversation so far: ` +
      this.transcript.map((t) => `${t.role}: ${t.text}`).join(' | ');

    await controlPlaneClient.postCallEvent({
      type: 'escalation_screen_pop',
      call_sid: this.callSid,
      account_id: this.agentConfig.account_id,
      agent_id: this.agentConfig.agent_id,
      summary,
    });

    if (this.telephony === 'sip') {
      await this.speak("I've flagged this for our team. A live transfer isn't available on this line.");
      return;
    }
    await this.speak("I'm going to connect you with one of our team members now, one moment.");

    const sipUri = this.agentConfig?.escalation?.sip_uri;
    if (sipUri) {
      try {
        // Built with the TwiML helper so a tenant-entered URI is XML-escaped.
        const twiml = new twilio.twiml.VoiceResponse();
        twiml.dial().sip(sipUri);
        await twilioClient().calls(this.callSid).update({ twiml: twiml.toString() });
      } catch (err) {
        logger.error({ err }, 'SIP REFER transfer failed');
      }
    }
  }

  async executeTool(name, args) {
    if (this.preview) {
      return controlPlaneClient.previewTool({
        accountId: this.agentConfig.account_id,
        agentId: this.agentConfig.agent_id,
        crm: this.agentConfig.preview_crm,
        tool: name,
        args,
      });
    }
    logger.info({ callSid: this.callSid, tool: name, args }, 'Executing tool call');
    // Tools are business logic that lives on the control plane (CRM writes,
    // booking lookups, tenant webhooks, etc.) — the Runtime just relays them.
    const result = await controlPlaneClient.postCallEvent({
      type: 'tool_call',
      call_sid: this.callSid,
      account_id: this.agentConfig.account_id,
      agent_id: this.agentConfig.agent_id,
      campaign_lead_id: this.campaignLeadId || undefined,
      tool: name,
      arguments: args,
    });
    if (result?.handoff) this.pendingHandoffReason = args?.reason || 'Agent handed the call to a person';
    return result;
  }

  hangUp() {
    try {
      this.twilioWs.close();
    } catch { /* already closed */ }
  }

  /**
   * Called on Twilio's "stop" event AND on socket close (index.js) — a
   * dropped socket never sends "stop", and without this the call would
   * never be recorded or billed. Idempotent so it only reports once.
   */
  /**
   * Records both sides of the call at Twilio. The agent's greeting should tell
   * callers they're recorded. Twilio reports the finished recording straight
   * to the control plane, which keeps only its id. A failure here never
   * affects the call itself.
   */
  startRecording() {
    const callbackBase = config.controlPlane.apiBase.replace(/\/$/, '');
    twilioClient().calls(this.callSid).recordings.create({
      recordingChannels: 'dual',
      recordingStatusCallback: `${callbackBase}/calls/recording`,
      recordingStatusCallbackEvent: ['completed'],
    }).then(() => logger.info({ callSid: this.callSid }, 'Recording started'))
      .catch((err) => logger.error({ err, callSid: this.callSid }, 'Could not start recording'));
  }

  async onStop() {
    if (this.ended) return;
    this.ended = true;
    this.pendingPlaybackMarks.clear();
    clearInterval(this.limitTimer);
    logger.info({ callSid: this.callSid }, 'Call ended');
    this.stt?.close();
    this.tts?.close();
    if (!this.callSid || (this.telephony === 'sip' && !this.agentConfig)) return;

    // Deepgram bills the full streamed audio duration, not just speech.
    if (this.costTracker) this.costTracker.addSttSeconds((Date.now() - this.costTracker.startedAt) / 1000);
    const cost = this.costTracker?.breakdown();
    await controlPlaneClient.postCallEvent({
      type: 'call_ended',
      call_sid: this.callSid,
      account_id: this.agentConfig?.account_id,
      agent_id: this.agentConfig?.agent_id,
      campaign_lead_id: this.campaignLeadId || undefined,
      campaign_id: this.agentConfig?.campaign_id || undefined,
      from_number: this.fromNumber || undefined,
      to_number: this.toNumber || undefined,
      transcript: this.transcript,
      escalated: this.escalated,
      cost,
    });
  }
}

module.exports = { CallSession };
