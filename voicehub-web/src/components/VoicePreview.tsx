'use client';

import { useEffect, useRef, useState } from 'react';

type Turn = { speaker: 'You' | 'Agent'; text: string };

function decodeSample(byte: number) {
  const value = ~byte & 255;
  const magnitude = (((value & 15) << 3) + 132) << ((value >> 4) & 7);
  return ((value & 128) ? 132 - magnitude : magnitude - 132) / 32768;
}

export default function VoicePreview(props: {
  agentId: string;
  crmOptions: { id: string; label: string }[];
} | { publicToken: string }) {
  const publicVoice = 'publicToken' in props;
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [message, setMessage] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [latency, setLatency] = useState<number | null>(null);
  const [crm, setCrm] = useState('');
  const [roomTone, setRoomTone] = useState(!publicVoice);
  const stopRef = useRef<(() => void) | null>(null);
  const audioNodeRef = useRef<AudioWorkletNode | null>(null);
  useEffect(() => () => stopRef.current?.(), []);
  useEffect(() => {
    audioNodeRef.current?.port.postMessage({ type: 'room-tone', enabled: roomTone });
  }, [roomTone]);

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
    let processor: AudioWorkletNode | undefined;
    let callerFinal: number | null = null;
    let pendingCaption: string | undefined;
    const clearAudio = () => {
      pendingCaption = undefined;
      processor?.port.postMessage({ type: 'clear' });
    };
    const stop = () => {
      if (stopped) return;
      stopped = true;
      window.clearTimeout(connectionTimer);
      clearAudio();
      stream?.getTracks().forEach((track) => track.stop());
      if (audio && audio.state !== 'closed') void audio.close();
      ws?.close();
      audioNodeRef.current = null;
      stopRef.current = null;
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
      await context.audioWorklet.addModule('/voice-preview-audio-v2.js?v=4');
      const microphone = context.createMediaStreamSource(stream);
      const audioNode = processor = new AudioWorkletNode(context, 'voice-preview-audio', { outputChannelCount: [1] });
      microphone.connect(audioNode).connect(context.destination);
      const endpoint = 'publicToken' in props ? '/api/widget/voice' : `/api/agents/${props.agentId}/voice-preview`;
      const body = 'publicToken' in props ? { token: props.publicToken } : { crm };
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not start the voice preview.');
      if (stopped) return;
      const socket = ws = new WebSocket(data.url);
      connectionTimer = window.setTimeout(() => {
        setMessage('The voice runtime did not connect. Try again.');
        stop();
      }, 12_000);
      socket.onopen = () => socket.send(JSON.stringify({ ticket: data.ticket, handsFree: true, micFormat: 'pcm16' }));
      audioNode.port.onmessage = ({ data: event }) => {
        if (!ready || socket.readyState !== WebSocket.OPEN) return;
        if (event.type === 'mic' && socket.bufferedAmount < 32_000) socket.send(event.frame);
        if (event.type === 'mark') socket.send(JSON.stringify({ event: 'mark', mark: { name: event.name } }));
        if (event.type === 'caption') {
          setTurns((old) => [...old, { speaker: 'Agent', text: event.text }]);
          setMessage((old) => old === 'Audio failed for this reply. Try speaking again.' ? '' : old);
        }
        if (event.type === 'audio-start' && callerFinal !== null) {
          setLatency(Math.round(performance.now() - callerFinal));
          callerFinal = null;
        }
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
            audioNodeRef.current = audioNode;
            audioNode.port.postMessage({ type: 'room-tone', enabled: roomTone });
            window.clearTimeout(connectionTimer);
            setStatus('live');
            break;
          case 'caller':
            callerFinal = performance.now();
            setTurns((old) => [...old, { speaker: 'You', text: event.text }]);
            break;
          case 'agent':
            pendingCaption = event.text;
            break;
          case 'preview_error':
            setMessage(event.message);
            break;
          case 'clear':
            clearAudio();
            break;
          case 'media': {
            const bytes = atob(event.media.payload);
            const samples = new Float32Array(bytes.length);
            for (let index = 0; index < bytes.length; index++) samples[index] = decodeSample(bytes.charCodeAt(index));
            if (samples.length) {
              audioNode.port.postMessage({ type: 'audio', samples, caption: pendingCaption }, [samples.buffer]);
              pendingCaption = undefined;
            }
            break;
          }
          case 'mark':
            audioNode.port.postMessage({ type: 'mark', name: event.mark.name });
            break;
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
      <p className="text-sm text-ink-muted">Speak naturally. If you talk while the agent is speaking, it pauses automatically so you can take a turn.</p>
      {!publicVoice && <>
      <label className="inline-flex items-center gap-2 text-sm">
        <input type="checkbox" checked={roomTone} disabled={status === 'connecting'}
          onChange={(event) => setRoomTone(event.target.checked)} />
        Room ambience
      </label>
      <label className="block text-sm">
        CRM for this preview
        <select className="block mt-1 border px-3 py-2" value={crm} disabled={status !== 'idle'}
          onChange={(event) => setCrm(event.target.value)}>
          <option value="">No CRM</option>
          <option value="demo">Demo CRM</option>
          {props.crmOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>
      {crm === 'demo' && (
        <p className="text-sm text-ink-muted">Try asking for case DEMO-1042 for sam@example.com.</p>
      )}
      </>}
      {publicVoice && <p className="text-sm text-ink-muted">You’re speaking with an AI assistant. Your microphone is used to transcribe what you say during this session.</p>}
      <div className="flex flex-wrap items-center gap-3">
        {status === 'idle'
          ? <button className="btn-primary" onClick={start}>{publicVoice ? 'Start voice chat' : 'Start microphone test'}</button>
          : <button className="btn-ghost" onClick={() => stopRef.current?.()}>{publicVoice ? 'End voice chat' : 'End test'}</button>}
        <span className="text-sm text-ink-muted" role="status">
          {status === 'connecting' ? 'Connecting…' : status === 'live' ? 'Microphone live' : 'Microphone off'}
        </span>
      </div>
      {message && <p className="text-sm text-orange-700" role="status">{message}</p>}
      {!publicVoice && latency !== null && <p className="text-sm text-ink-soft">Latest response: {(latency / 1000).toFixed(2)} s from final transcript to first audio</p>}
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
