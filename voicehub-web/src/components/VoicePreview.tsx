'use client';

import { useEffect, useRef, useState } from 'react';

type Turn = { speaker: 'You' | 'Agent'; text: string };

function decodeSample(byte: number) {
  const value = ~byte & 255;
  const magnitude = (((value & 15) << 3) + 132) << ((value >> 4) & 7);
  return ((value & 128) ? 132 - magnitude : magnitude - 132) / 32768;
}

export default function VoicePreview({ agentId }: { agentId: string }) {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [message, setMessage] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [latency, setLatency] = useState<number | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const interruptRef = useRef<(() => void) | null>(null);
  useEffect(() => () => stopRef.current?.(), []);

  async function start() {
    if (stopRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.AudioWorkletNode) {
      setMessage('This browser does not support the microphone preview. Try current Safari, Chrome or Firefox.');
      return;
    }
    setStatus('connecting');
    setMessage('');
    setTurns([]);
    setLatency(null);

    let audio: AudioContext | undefined;
    let stream: MediaStream | undefined;
    let ws: WebSocket | undefined;
    let connectionTimer: number | undefined;
    let stopped = false;
    let ready = false;
    let nextAudio = 0;
    let callerFinal: number | null = null;
    const playing = new Set<AudioBufferSourceNode>();
    const clearAudio = () => {
      for (const source of playing) source.stop();
      playing.clear();
      nextAudio = 0;
    };
    const stop = () => {
      if (stopped) return;
      stopped = true;
      window.clearTimeout(connectionTimer);
      clearAudio();
      stream?.getTracks().forEach((track) => track.stop());
      if (audio && audio.state !== 'closed') void audio.close();
      ws?.close();
      stopRef.current = null;
      interruptRef.current = null;
      setStatus('idle');
    };
    stopRef.current = stop;

    try {
      const context = audio = new AudioContext();
      await context.resume();
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
      if (stopped) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      await context.audioWorklet.addModule('/voice-preview-mic.js');
      const microphone = context.createMediaStreamSource(stream);
      const encoder = new AudioWorkletNode(context, 'voice-preview-mic');
      microphone.connect(encoder).connect(context.destination);
      const response = await fetch(`/api/agents/${agentId}/voice-preview`, { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not start the voice preview.');
      if (stopped) return;
      const socket = ws = new WebSocket(data.url);
      interruptRef.current = () => {
        if (socket.readyState !== WebSocket.OPEN) return;
        socket.send(JSON.stringify({ event: 'interrupt' }));
        clearAudio();
      };
      connectionTimer = window.setTimeout(() => {
        setMessage('The voice runtime did not connect. Try again.');
        stop();
      }, 12_000);
      socket.onopen = () => socket.send(JSON.stringify({ ticket: data.ticket }));
      encoder.port.onmessage = ({ data: frame }) => {
        if (ready && socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 32_000) socket.send(frame);
      };
      socket.onclose = (event) => {
        if (stopped) return;
        setMessage(event.reason || (ready ? 'Preview ended.' : 'Could not connect to the voice runtime.'));
        stop();
      };
      socket.onmessage = ({ data: payload }) => {
        if (stopped) return;
        const event = JSON.parse(payload);
        switch (event.event) {
          case 'ready':
            ready = true;
            window.clearTimeout(connectionTimer);
            setStatus('live');
            break;
          case 'caller':
            callerFinal = performance.now();
            setTurns((old) => [...old, { speaker: 'You', text: event.text }]);
            break;
          case 'agent':
            setTurns((old) => [...old, { speaker: 'Agent', text: event.text }]);
            break;
          case 'preview_error':
            setMessage(event.message);
            break;
          case 'clear':
            clearAudio();
            break;
          case 'media': {
            const bytes = atob(event.media.payload);
            if (!bytes.length) break;
            const buffer = context.createBuffer(1, bytes.length, 8000);
            const samples = buffer.getChannelData(0);
            for (let index = 0; index < bytes.length; index++) samples[index] = decodeSample(bytes.charCodeAt(index));
            const source = context.createBufferSource();
            source.buffer = buffer;
            source.connect(context.destination);
            const startAt = Math.max(nextAudio, context.currentTime + 0.015);
            nextAudio = startAt + buffer.duration;
            if (callerFinal !== null) {
              setLatency(Math.round(performance.now() - callerFinal + (startAt - context.currentTime) * 1000));
              callerFinal = null;
            }
            source.onended = () => playing.delete(source);
            playing.add(source);
            source.start(startAt);
            break;
          }
          case 'mark': {
            const source = Array.from(playing).at(-1);
            const acknowledge = () => {
              if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ event: 'mark', mark: event.mark }));
            };
            if (source) source.addEventListener('ended', acknowledge, { once: true });
            else acknowledge();
            break;
          }
        }
      };
    } catch (error) {
      if (stopped) return;
      setMessage(error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Allow microphone access in your browser and try again.'
        : error instanceof Error ? error.message : 'Could not open the microphone.');
      stop();
    }
  }

  return (
    <div className="panel p-5 sm:p-6 space-y-5">
      <p className="text-sm text-ink-muted">Talk after the agent finishes, or select Interrupt and speak to take over. The microphone pauses during playback to prevent speaker feedback.</p>
      <div className="flex flex-wrap items-center gap-3">
        {status === 'idle'
          ? <button className="btn-primary" onClick={start}>Start microphone test</button>
          : <button className="btn-ghost" onClick={() => stopRef.current?.()}>End test</button>}
        {status === 'live' && <button className="btn-primary" onClick={() => interruptRef.current?.()}>Interrupt and speak</button>}
        <span className="text-sm text-ink-muted" role="status">
          {status === 'connecting' ? 'Connecting…' : status === 'live' ? 'Microphone live' : 'Microphone off'}
        </span>
      </div>
      {message && <p className="text-sm text-orange-700" role="status">{message}</p>}
      {latency !== null && <p className="text-sm text-ink-soft">Latest response: {(latency / 1000).toFixed(2)} s from final transcript to first audio</p>}
      {turns.length > 0 && (
        <div className="border-t border-line pt-4">
          <h2 className="panel-title mb-3">Transcript</h2>
          <ol className="space-y-2 text-sm" aria-live="polite">
            {turns.map((turn, index) => <li key={index}><strong>{turn.speaker}</strong> · {turn.text}</li>)}
          </ol>
        </div>
      )}
    </div>
  );
}
