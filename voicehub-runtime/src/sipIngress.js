const { timingSafeEqual, randomUUID } = require('node:crypto');
const { CallSession } = require('./mediaStreamHandler');
const logger = require('./lib/logger');

const allowedNumbers = new Map(Object.entries(JSON.parse(process.env.SIP_GATEWAY_ACCOUNTS || '{}')));

function authenticateSipGateway(req) {
  const key = process.env.SIP_GATEWAY_SECRET;
  const number = req.headers['x-voiceup-number'];
  const accountId = allowedNumbers.get(number);
  if (!key || key.length < 32 || typeof accountId !== 'string' || !accountId ||
      typeof number !== 'string' || !/^\+[1-9]\d{6,14}$/.test(number)) return false;
  const expected = Buffer.from('Bearer ' + key);
  const supplied = Buffer.from(req.headers.authorization || '');
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

function attachSipCall(ws, req) {
  const call = new CallSession(ws, { telephony: 'sip' });
  const id = 'sip-' + randomUUID();
  ws.on('error', (err) => logger.warn({ err, callSid: id }, 'SIP gateway connection failed'));
  ws.on('close', () => call.onStop().catch((err) => logger.error({ err, callSid: id }, 'SIP finalization failed')));
  ws.on('message', (payload, binary) => {
    if (binary) {
      if (!call.ended && payload.length) call.stt?.sendAudio(payload);
      return;
    }
    try {
      const msg = JSON.parse(payload);
      if (msg.event === 'mark' && typeof msg.mark?.name === 'string') {
        void call.handleEvent(msg);
      }
    } catch { /* Ignore malformed playback acknowledgements. */ }
  });
  call.onStart({
    streamSid: id, callSid: id, customParameters: { to: req.headers['x-voiceup-number'] },
  }, allowedNumbers.get(req.headers['x-voiceup-number'])).catch((err) => {
    logger.error({ err, callSid: id }, 'SIP call initialization failed');
    ws.close(1011, 'Call setup failed');
  });
}

module.exports = { authenticateSipGateway, attachSipCall };
