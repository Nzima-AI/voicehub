const http = require('http');
const express = require('express');
const { WebSocketServer } = require('ws');
const config = require('./config');
const logger = require('./lib/logger');
const metrics = require('./lib/metrics');
const deadLetterQueue = require('./lib/deadLetterQueue');
const { postCallEventOnce } = require('./services/controlPlaneClient');
const twilioRoutes = require('./twilioRoutes');
const { CallSession } = require('./mediaStreamHandler');
const { authenticateSipGateway, attachSipCall } = require('./sipIngress');
const { createVoicePreviewServer } = require('./voicePreview');

const app = express();
app.use('/', twilioRoutes);

app.get('/healthz', (req, res) => res.json({ ok: true, service: 'voicehub-runtime' }));

// Live provider check (voice and AI) with this service's keys; sizes and timings only.
// Guarded by CRON_SECRET so it can't be used to run up provider costs.
app.get('/diagnostics', async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' });
  const { checkProviders } = require('./lib/diagnostics');
  res.json(await checkProviders());
});

// Prometheus scrape target, served on the main app port.
app.get('/metrics', (req, res) => {
  res.set('Content-Type', 'text/plain; version=0.0.4');
  res.send(metrics.render());
});

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });
const sipWss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
const previewWss = createVoicePreviewServer();
server.on('upgrade', (req, socket, head) => {
  const path = req.url?.split('?')[0];
  const target = path === '/media-stream' ? wss : path === '/voice-preview' ? previewWss : path === '/sip-media' ? sipWss : null;
  if (!target || shuttingDown) return socket.destroy();
  if (target === sipWss && !authenticateSipGateway(req)) {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    return;
  }
  target.handleUpgrade(req, socket, head, (ws) => target.emit('connection', ws, req));
});

let activeConnections = 0;
const openSockets = new Set();
let shuttingDown = false;

sipWss.on('connection', (ws, req) => {
  openSockets.add(ws);
  ws.on('close', () => openSockets.delete(ws));
  attachSipCall(ws, req);
});

previewWss.on('connection', (ws) => {
  openSockets.add(ws);
  ws.on('close', () => openSockets.delete(ws));
});

wss.on('connection', (ws) => {
  if (shuttingDown) {
    // Refuse new calls once a shutdown has been requested — Twilio will
    // retry against another machine rather than have a call dropped
    // mid-setup by a process that's about to exit.
    ws.close(1001, 'Server shutting down');
    return;
  }

  const session = new CallSession(ws);
  openSockets.add(ws);
  activeConnections++;
  metrics.setGauge('voicehub_active_calls', {}, activeConnections);
  metrics.incCounter('voicehub_calls_total');
  logger.info({ activeConnections }, 'New Twilio media stream connection');

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    session.handleEvent(msg).catch((err) => {
      logger.error({ err }, 'Error handling media stream event');
      metrics.incCounter('voicehub_call_errors_total');
    });
  });

  ws.on('close', () => {
    session.onStop().catch((err) => logger.error({ err }, 'Error finalising call on socket close'));
    openSockets.delete(ws);
    activeConnections--;
    metrics.setGauge('voicehub_active_calls', {}, activeConnections);
    logger.info({ callSid: session.callSid, activeConnections }, 'Media stream connection closed');
  });

  ws.on('error', (err) => {
    logger.error({ err, callSid: session.callSid }, 'Media stream WS error');
    metrics.incCounter('voicehub_call_errors_total');
  });
});

server.listen(config.port, () => {
  logger.info(`VoiceHub Runtime listening on :${config.port}`);
});

// Flushes anything queued from a previous run (if DATA_DIR survived a
// restart via a mounted volume) immediately on boot, then keeps sweeping
// periodically so entries queued while the control plane was down get
// flushed once it recovers, without needing another restart.
deadLetterQueue.sweep(postCallEventOnce).catch((err) => logger.error({ err }, 'Initial dead-letter sweep failed'));
const deadLetterSweepInterval = setInterval(() => {
  deadLetterQueue.sweep(postCallEventOnce).catch((err) => logger.error({ err }, 'Dead-letter sweep failed'));
}, 60_000);

// The scheduler. On Render's free plan the service sleeps after 15 minutes
// without inbound traffic, so it pings its own public address to stay awake,
// and it triggers the control plane's 5-minute job (campaign dialling,
// waiting-customer alerts, webhook retries, invoices), which GitHub's
// schedule only runs every few hours. Each is on when its setting is present.
const selfUrl = process.env.RENDER_EXTERNAL_URL;
const tickUrl = process.env.CONTROL_PLANE_TICK_URL; // e.g. https://voicehub-nu.vercel.app/api/campaigns/dial-tick
const cronSecret = process.env.CRON_SECRET;
const keepAwakeInterval = selfUrl
  ? setInterval(() => {
    fetch(`${selfUrl}/healthz`, { signal: AbortSignal.timeout(10_000) }).catch(() => { /* the next ping tries again */ });
  }, 4 * 60_000)
  : null;
const tickInterval = tickUrl && cronSecret
  ? setInterval(() => {
    fetch(tickUrl, { headers: { Authorization: `Bearer ${cronSecret}` }, signal: AbortSignal.timeout(55_000) })
      .then((res) => { if (!res.ok) logger.warn({ status: res.status }, 'Scheduled tick was refused'); })
      .catch((err) => logger.warn({ err: err.message }, 'Scheduled tick failed'));
  }, 5 * 60_000)
  : null;

process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled rejection'));
process.on('uncaughtException', (err) => logger.error({ err }, 'Uncaught exception'));

/**
 * Graceful shutdown for zero-downtime deploys. Render sends SIGTERM to the
 * old instance once the new one is healthy — without this, an in-progress
 * phone call gets its audio socket yanked mid-sentence. Instead: stop
 * accepting new connections immediately, let existing calls run to
 * completion, and only exit once they've all closed (or a hard timeout
 * passes, so a stuck call can't block a deploy forever).
 */
const SHUTDOWN_GRACE_MS = 30_000;

function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal, activeConnections }, 'Shutdown signal received — draining active calls');

  clearInterval(deadLetterSweepInterval);
  if (keepAwakeInterval) clearInterval(keepAwakeInterval);
  if (tickInterval) clearInterval(tickInterval);
  server.close(); // stop accepting new HTTP/WS connections

  const start = Date.now();
  const checkInterval = setInterval(() => {
    if (openSockets.size === 0) {
      clearInterval(checkInterval);
      logger.info('All calls drained — exiting');
      process.exit(0);
    } else if (Date.now() - start > SHUTDOWN_GRACE_MS) {
      clearInterval(checkInterval);
      logger.warn({ remaining: openSockets.size }, 'Shutdown grace period expired — force-closing remaining calls');
      for (const ws of openSockets) ws.close(1001, 'Server shutting down');
      process.exit(0);
    }
  }, 500);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
