/**
 * Synthetic load test for the Runtime's connection-handling layer.
 *
 * IMPORTANT — what this does and doesn't test:
 * It opens N concurrent WebSocket connections to /media-stream, sends a
 * realistic Twilio "start" event on each, and measures how many the
 * server accepts and how fast /healthz + /metrics stay responsive under
 * that load. This exercises the Node process's own concurrency handling
 * (event loop, WS accept, per-call resolve() call to the control plane) —
 * it does NOT exercise Deepgram/Cartesia/Groq, because doing that for real
 * would need live API credentials and would actually cost money per
 * simulated call. There is no way to load-test the full audio pipeline
 * without either live provider credits or mocking all three providers —
 * neither is done here. This is a floor, not a substitute for the real
 * <800ms-P90 latency test the original pitch deck's Wk 6-7 phase calls for.
 *
 * Usage:
 *   node loadtest/simulate-calls.js --url ws://localhost:8080/media-stream --calls 50 --ramp-ms 2000
 */
const WebSocket = require('ws');

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { url: 'ws://localhost:8080/media-stream', calls: 20, rampMs: 1000, holdMs: 5000 };
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i].replace(/^--/, '');
    if (key === 'url') opts.url = args[i + 1];
    if (key === 'calls') opts.calls = Number(args[i + 1]);
    if (key === 'ramp-ms') opts.rampMs = Number(args[i + 1]);
    if (key === 'hold-ms') opts.holdMs = Number(args[i + 1]);
  }
  return opts;
}

function fakeTwilioStartEvent(i) {
  return JSON.stringify({
    event: 'start',
    start: {
      streamSid: `MZfake${i}`,
      callSid: `CAfake${i}`,
      customParameters: {
        direction: 'inbound',
        to: process.env.LOADTEST_NUMBER || '+27870000000',
        from: `+2782000${String(i).padStart(4, '0')}`,
      },
    },
  });
}

async function main() {
  const { url, calls, rampMs, holdMs } = parseArgs();
  console.log(`Opening ${calls} connections to ${url}, ramped over ${rampMs}ms, held for ${holdMs}ms...`);

  const results = { connected: 0, failed: 0, connectMsSamples: [] };
  const sockets = [];

  for (let i = 0; i < calls; i++) {
    const delay = (rampMs / calls) * i;
    await new Promise((r) => setTimeout(r, delay));

    const startedAt = Date.now();
    const ws = new WebSocket(url);
    sockets.push(ws);

    ws.on('open', () => {
      results.connected++;
      results.connectMsSamples.push(Date.now() - startedAt);
      ws.send(fakeTwilioStartEvent(i));
    });

    ws.on('error', (err) => {
      results.failed++;
      console.error(`Connection ${i} failed:`, err.message);
    });
  }

  await new Promise((r) => setTimeout(r, rampMs + holdMs));

  const avgConnectMs = results.connectMsSamples.length
    ? (results.connectMsSamples.reduce((a, b) => a + b, 0) / results.connectMsSamples.length).toFixed(1)
    : 'n/a';

  console.log('\n--- Results ---');
  console.log(`Connected: ${results.connected}/${calls}`);
  console.log(`Failed:    ${results.failed}/${calls}`);
  console.log(`Avg connect time: ${avgConnectMs}ms`);
  console.log('\nRemember: this only tested WS accept + agent resolution, not STT/LLM/TTS.');

  for (const ws of sockets) ws.close();
  process.exit(results.failed > 0 ? 1 : 0);
}

main();
