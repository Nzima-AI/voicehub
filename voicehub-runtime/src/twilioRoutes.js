const express = require('express');
const twilio = require('twilio');
const config = require('./config');
const logger = require('./lib/logger');

const router = express.Router();

/** Validates that a webhook actually came from Twilio before trusting it. */
function validateTwilioSignature(req, res, next) {
  if (!config.twilio.validateSignature) return next();

  const signature = req.headers['x-twilio-signature'];
  const url = `https://${config.publicHostname}${req.originalUrl}`;
  const valid = twilio.validateRequest(config.twilio.authToken, signature, url, req.body);

  if (!valid) {
    logger.warn({ url }, 'Rejected webhook with invalid Twilio signature');
    return res.status(403).send('Invalid signature');
  }
  next();
}

/**
 * Incoming call webhook (inbound only). Returns TwiML that opens a
 * bidirectional Media Stream to this same service's WebSocket endpoint,
 * passing the dialled number through as a custom parameter so the WS
 * handler resolves the tenant/agent by the number the caller dialled.
 */
router.post('/voice/incoming', express.urlencoded({ extended: false }), validateTwilioSignature, (req, res) => {
  const toNumber = req.body.To;
  const fromNumber = req.body.From;

  const twiml = new twilio.twiml.VoiceResponse();
  const connect = twiml.connect();
  const stream = connect.stream({ url: `wss://${config.publicHostname}/media-stream` });
  stream.parameter({ name: 'direction', value: 'inbound' });
  stream.parameter({ name: 'to', value: toNumber });
  stream.parameter({ name: 'from', value: fromNumber });

  res.type('text/xml').send(twiml.toString());
});

/**
 * Answer webhook for OUTBOUND campaign calls — this is the `url` the
 * control plane's placeOutboundCall() gives Twilio when it places the call
 * via the REST API (see voicehub-web's src/lib/twilioOutbound.ts). The key
 * difference from /voice/incoming: agent resolution has to key off the
 * *business* number (the "From" on an outbound call is the tenant's own
 * number) rather than "To", which is the lead's personal number and isn't
 * in the PhoneNumber table at all. campaign_lead_id/agent_id ride along as
 * query params so the media stream handler can report back which lead this
 * call belongs to.
 */
router.post('/voice/outbound-answer', express.urlencoded({ extended: false }), validateTwilioSignature, async (req, res) => {
  const businessNumber = req.body.From; // the tenant's number — used for agent resolution
  const leadNumber = req.body.To;
  const campaignLeadId = req.query.campaign_lead_id;
  const agentId = req.query.agent_id;

  const twiml = new twilio.twiml.VoiceResponse();

  // Answering machine (the call was placed with machine detection): leave the
  // campaign's message after the beep if it has one, otherwise hang up. The
  // dialer is told either way, since no media stream (and so no call_ended) follows.
  const answeredBy = req.body.AnsweredBy || '';
  if (answeredBy.startsWith('machine') || answeredBy === 'fax') {
    const message = typeof req.query.vm === 'string' ? req.query.vm.slice(0, 600) : '';
    const left = Boolean(message) && answeredBy !== 'fax' && answeredBy !== 'machine_start';
    if (left) twiml.say({ voice: 'Polly.Ayanda-Neural', language: 'en-ZA' }, message);
    twiml.hangup();
    res.type('text/xml').send(twiml.toString());
    const controlPlaneClient = require('./services/controlPlaneClient');
    controlPlaneClient.postCallEvent({
      type: 'status_callback',
      call_sid: req.body.CallSid,
      call_status: left ? 'voicemail-left' : 'machine',
      campaign_lead_id: campaignLeadId || undefined,
    }).catch((err) => logger.error({ err }, 'Could not report an answering machine'));
    return;
  }

  const connect = twiml.connect();
  const stream = connect.stream({ url: `wss://${config.publicHostname}/media-stream` });
  stream.parameter({ name: 'direction', value: 'outbound' });
  stream.parameter({ name: 'to', value: businessNumber }); // deliberately the business number, not the lead's
  stream.parameter({ name: 'from', value: leadNumber });
  stream.parameter({ name: 'campaign_lead_id', value: campaignLeadId || '' });
  stream.parameter({ name: 'agent_id', value: agentId || '' });

  res.type('text/xml').send(twiml.toString());
});

/**
 * Call status callbacks (ringing/answered/completed) — relayed to the
 * control plane for billing reconciliation AND, when campaign_lead_id is
 * present (only ever true for outbound campaign calls), so the dialer can
 * mark a lead NO_ANSWER/FAILED for calls that never connect to the stream
 * at all — those never trigger call_ended, this status callback is the
 * only signal that call is over.
 */
router.post('/voice/status', express.urlencoded({ extended: false }), validateTwilioSignature, async (req, res) => {
  const controlPlaneClient = require('./services/controlPlaneClient');
  await controlPlaneClient.postCallEvent({
    type: 'status_callback',
    call_sid: req.body.CallSid,
    call_status: req.body.CallStatus,
    call_duration: req.body.CallDuration,
    campaign_lead_id: req.query.campaign_lead_id || undefined,
  });
  res.sendStatus(200);
});

module.exports = router;
