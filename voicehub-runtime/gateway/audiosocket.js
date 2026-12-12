const net = require('node:net');
const WebSocket = require('ws');
const { pcm16ToMulaw } = require('../src/services/audioUtils');

function decodeMulaw(bytes) {
  const pcm = Buffer.allocUnsafe(bytes.length * 2);
  for (let i = 0; i < bytes.length; i++) {
    const value = ~bytes[i] & 255;
    const magnitude = (((value & 15) << 3) + 132) << ((value >> 4) & 7);
    pcm.writeInt16LE(value & 128 ? 132 - magnitude : magnitude - 132, i * 2);
  }
  return pcm;
}

function packet(type, payload) {
  const header = Buffer.alloc(3);
  header[0] = type;
  header.writeUInt16BE(payload.length, 1);
  return Buffer.concat([header, payload]);
}

function bridge(socket, { url, secret, number }) {
  let ws;
  let input = Buffer.alloc(0);
  let playback = [];
  let queuedBytes = 0;
  let playbackTimer;
  let bufferedInput = [];
  let bufferedInputSize = 0;
  let ended = false;

  function stop() {
    if (ended) return;
    ended = true;
    clearTimeout(playbackTimer);
    socket.destroy();
    ws?.close();
  }

  function play() {
    playbackTimer = undefined;
    if (ended) return;
    while (playback[0]?.mark) {
      ws.send(JSON.stringify({ event: 'mark', mark: playback.shift().mark }));
    }
    const pcm = playback.shift()?.pcm;
    if (!pcm) return;
    queuedBytes -= pcm.length;
    if (!socket.write(packet(0x10, pcm))) {
      // A stalled local PBX cannot play real-time audio reliably.
      stop();
      return;
    }
    playbackTimer = setTimeout(play, pcm.length / 16);
  }

  function connect() {
    ws = new WebSocket(url, {
      headers: { Authorization: 'Bearer ' + secret, 'X-VoiceUp-Number': number },
      handshakeTimeout: 5000, maxPayload: 4096,
    });
    ws.on('open', () => {
      for (const audio of bufferedInput) ws.send(audio);
      bufferedInput = [];
      bufferedInputSize = 0;
    });
    ws.on('close', stop);
    ws.on('error', (err) => { console.error('SIP bridge WebSocket:', err.message); stop(); });
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw);
        if (msg.event === 'clear') {
          playback = [];
          queuedBytes = 0;
          clearTimeout(playbackTimer);
          playbackTimer = undefined;
          return;
        }
        if (msg.event === 'media') {
          const pcm = decodeMulaw(Buffer.from(msg.media.payload, 'base64'));
          if (!pcm.length || queuedBytes + pcm.length > 480000) return stop();
          queuedBytes += pcm.length;
          playback.push({ pcm });
        } else if (msg.event === 'mark') {
          playback.push({ mark: msg.mark });
        }
        if (playback.length > 2000) return stop();
        if (!playbackTimer) play();
      } catch { stop(); }
    });
  }

  socket.setTimeout(15000, stop);
  socket.on('error', stop);
  socket.on('close', stop);
  socket.on('data', (chunk) => {
    if (ended) return;
    input = Buffer.concat([input, chunk]);
    while (input.length >= 3) {
      const type = input[0];
      const length = input.readUInt16BE(1);
      if (length > 4096) return stop();
      if (input.length < 3 + length) return;
      const payload = input.subarray(3, 3 + length);
      input = input.subarray(3 + length);
      if (!ws) {
        if (type !== 0x01 || length !== 16) return stop();
        connect();
      } else if (type === 0 || type === 0xff) {
        return stop();
      } else if (type === 0x10 && length && length % 2 === 0) {
        const audio = pcm16ToMulaw(payload);
        if (ws.readyState === WebSocket.OPEN) {
          if (ws.bufferedAmount > 32000) return stop();
          ws.send(audio);
        } else if (ws.readyState === WebSocket.CONNECTING && bufferedInputSize + audio.length <= 8000) {
          bufferedInput.push(audio);
          bufferedInputSize += audio.length;
        }
      }
    }
  });
}

if (require.main === module) {
  const url = new URL(process.env.SIP_GATEWAY_URL || '');
  const secret = process.env.SIP_GATEWAY_SECRET;
  const routes = Object.entries(JSON.parse(process.env.SIP_GATEWAY_ROUTES || '{}'));
  if (url.protocol !== 'wss:' || url.pathname !== '/sip-media' || url.username || url.password ||
      !secret || secret.length < 32 || !routes.length ||
      routes.some(([port, number]) => !/^\d{4,5}$/.test(port) || Number(port) < 1024 ||
        Number(port) > 65535 || !/^\+[1-9]\d{6,14}$/.test(number))) {
    throw new Error('Set SIP_GATEWAY_URL, SIP_GATEWAY_SECRET and SIP_GATEWAY_ROUTES.');
  }
  for (const [port, number] of routes) {
    const server = net.createServer((socket) => bridge(socket, { url, secret, number }));
    server.listen(Number(port), '127.0.0.1', () => console.log('AudioSocket listening on localhost port ' + port));
  }
}

module.exports = { bridge };
