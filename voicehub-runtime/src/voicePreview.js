const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const config = require('./config');
const { CallSession } = require('./mediaStreamHandler');
const logger = require('./lib/logger');

const usedTickets = new Map();
const silence = Buffer.alloc(1600, 0xff);
const pcmSilence = Buffer.alloc(1600);

function openTicket(ticket, origin) {
  if (!config.controlPlane.apiSecret || typeof ticket !== 'string') throw new Error('Missing ticket');
  const packed = Buffer.from(ticket, 'base64url');
  const key = crypto.createHash('sha256').update('voice-preview:' + config.controlPlane.apiSecret).digest();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, packed.subarray(0, 12));
  decipher.setAuthTag(packed.subarray(12, 28));
  const payload = JSON.parse(Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]));
  const now = Date.now();
  for (const [id, expires] of usedTickets) {
    if (expires <= now) usedTickets.delete(id);
  }
  if (payload.expires <= now || payload.origin !== origin || usedTickets.has(payload.id)) {
    throw new Error('Preview ticket is invalid or expired');
  }
  usedTickets.set(payload.id, payload.expires);
  return payload;
}

function createVoicePreviewServer() {
  const server = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  server.on('connection', (ws, req) => {
    let session;
    let sessionTimer;
    let handsFree = false;
    let widebandMic = false;
    const authTimer = setTimeout(() => ws.close(1008, 'Preview ticket required'), 5000);
    ws.on('error', (err) => logger.warn({ err }, 'Voice preview socket error'));
    ws.on('close', () => {
      clearTimeout(authTimer);
      clearTimeout(sessionTimer);
      session?.onStop().catch((err) => logger.error({ err }, 'Voice preview cleanup failed'));
    });
    ws.on('message', (data, binary) => {
      if (!session) {
        try {
          const request = JSON.parse(data);
          const { ticket } = request;
          const { id, agent } = openTicket(ticket, req.headers.origin);
          clearTimeout(authTimer);
          handsFree = request.handsFree === true;
          widebandMic = request.micFormat === 'pcm16';
          session = new CallSession(ws, { preview: true, handsFree, widebandMic });
          sessionTimer = setTimeout(() => ws.close(1000, 'Preview time limit reached'), 180_000);
          ws.send(JSON.stringify({ event: 'ready' }));
          session.startPreview(id, agent).catch((err) => {
            logger.error({ err }, 'Voice preview setup failed');
            ws.close(1011, 'Voice preview could not start');
          });
        } catch {
          ws.close(1008, 'Invalid or expired preview ticket');
        }
        return;
      }
      if (binary) {
        // Keep the STT stream open without feeding the agent's speaker audio back to it.
        if (data.length <= silence.length) {
          const playing = session.currentSpeechContextId || session.pendingPlaybackMarks.size
            || Date.now() < (session.previewMicResumeAt || 0);
          const quiet = widebandMic ? pcmSilence : silence;
          session.stt?.sendAudio(!handsFree && playing ? quiet.subarray(0, data.length) : data);
        }
        return;
      }
      try {
        const msg = JSON.parse(data);
        if (msg.event === 'mark') void session.handleEvent(msg);
        if (msg.event === 'interrupt') {
          session.previewMicResumeAt = Date.now() + 150;
          session.handleBargeIn();
        }
      } catch { /* ignore malformed playback acknowledgements */ }
    });
  });
  return server;
}

module.exports = { createVoicePreviewServer };
