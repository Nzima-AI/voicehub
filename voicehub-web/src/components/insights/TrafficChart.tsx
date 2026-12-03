'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

export interface TrafficDay { label: string; calls: number; chats: number }

export default function TrafficChart({ days }: { days: TrafficDay[] }) {
  const [range, setRange] = useState(days.length);
  const [cursor, setCursor] = useState<number>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const points = useMemo(() => days.slice(-range), [days, range]);
  const index = Math.min(cursor ?? points.length - 1, points.length - 1);
  const selected = points[index];
  const max = Math.max(4, Math.ceil(Math.max(...points.flatMap((p) => [p.calls, p.chats])) / 4) * 4);

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const draw = () => {
      const { width, height } = node.getBoundingClientRect();
      const scale = window.devicePixelRatio || 1;
      node.width = width * scale;
      node.height = height * scale;
      const ctx = node.getContext('2d');
      if (!ctx) return;
      ctx.scale(scale, scale);
      const top = 12, bottom = height - 14;
      const x = (i: number) => 8 + i * (width - 16) / Math.max(points.length - 1, 1);
      const y = (n: number) => bottom - (bottom - top) * n / max;
      ctx.strokeStyle = '#ffffff20';
      for (let n = 0; n <= 4; n++) {
        ctx.beginPath();
        ctx.moveTo(0, y(n * max / 4));
        ctx.lineTo(width, y(n * max / 4));
        ctx.stroke();
      }
      const series = [{ key: 'calls', color: '#f6a76a', fill: '#f6a76a48' }, { key: 'chats', color: '#86e2ca', fill: '#86e2ca32' }] as const;
      for (const { key, color, fill } of series) {
        ctx.beginPath();
        points.forEach((p, i) => i === 0 ? ctx.moveTo(x(i), y(p[key])) : ctx.lineTo(x(i), y(p[key])));
        ctx.strokeStyle = color;
        ctx.lineJoin = 'round';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.lineTo(x(points.length - 1), bottom);
        ctx.lineTo(x(0), bottom);
        const gradient = ctx.createLinearGradient(0, top, 0, bottom);
        gradient.addColorStop(0, fill);
        gradient.addColorStop(1, '#00000000');
        ctx.fillStyle = gradient;
        ctx.fill();
      }
      if (!selected) return;
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#ffffff77';
      ctx.lineWidth = 1;
      ctx.moveTo(x(index), top);
      ctx.lineTo(x(index), bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const { key, color } of series) {
        ctx.beginPath();
        ctx.arc(x(index), y(selected[key]), 4, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      }
    };
    const observer = new ResizeObserver(draw);
    observer.observe(node);
    draw();
    return () => observer.disconnect();
  }, [points, index, max, selected]);

  return (
    <section className="vh-traffic">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2>Interaction volume</h2>
          <div className="mt-2 flex gap-4 text-xs text-[#b8ccc7]">
            <span><i style={{ background: '#f6a76a' }} />Calls</span>
            <span><i style={{ background: '#86e2ca' }} />Chats</span>
          </div>
        </div>
        {days.length > 7 && <div className="vh-segment vh-segment-dark" aria-label="Chart range">
          {[7, 30, 90].filter((n) => n <= days.length).map((n) => <button type="button" key={n} aria-pressed={range === n} onClick={() => { setRange(n); setCursor(undefined); }}>{n}D</button>)}
        </div>}
      </div>
      {selected && <div className="vh-chart-readout">
        <span>{selected.label}</span><span><b>{selected.calls}</b> calls</span><span><b>{selected.chats}</b> chats</span>
      </div>}
      <div className="flex gap-3">
        <div aria-hidden className="flex h-[190px] flex-col justify-between pb-[6px] pt-[5px] text-[10px] tabular-nums text-[#9bb5af]">{[max, max * .75, max / 2, max / 4, 0].map((n) => <span key={n}>{n}</span>)}</div>
        <div className="min-w-0 flex-1">
          <canvas ref={canvas} aria-hidden className="block h-[190px] w-full touch-pan-y"
            onPointerMove={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              const position = (event.clientX - box.left - 8) / Math.max(1, box.width - 16);
              setCursor(Math.max(0, Math.min(points.length - 1, Math.round(position * (points.length - 1)))));
            }} />
          <div className="flex justify-between text-[10px] text-[#9bb5af]" aria-hidden>
            {points.filter((_, i) => i === 0 || i === points.length - 1 || i === Math.floor(points.length / 2)).map((p) => <span key={p.label}>{p.label}</span>)}
          </div>
          {points.length > 1 && <input className="vh-chart-slider" aria-label="Inspect interactions by day" aria-valuetext={selected && `${selected.label}, ${selected.calls} calls and ${selected.chats} chats`} type="range" min={0} max={points.length - 1} value={index} onChange={(event) => setCursor(Number(event.target.value))} />}
        </div>
      </div>
    </section>
  );
}
