'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

const PLOT_INSET = 13;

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
      const x = (i: number) => PLOT_INSET + i * (width - PLOT_INSET * 2) / Math.max(points.length - 1, 1);
      const y = (n: number) => bottom - (bottom - top) * n / max;
      const columnWidth = Math.max(2, Math.min(24, (width - PLOT_INSET * 2) / points.length * .64));
      ctx.strokeStyle = '#e6edea';
      for (let n = 0; n <= 4; n++) {
        ctx.beginPath();
        ctx.moveTo(0, y(n * max / 4));
        ctx.lineTo(width, y(n * max / 4));
        ctx.stroke();
      }
      if (!selected) return;

      const selectedX = x(index);
      ctx.fillStyle = 'rgba(11, 59, 60, .05)';
      ctx.fillRect(selectedX - columnWidth * .75, top, columnWidth * 1.5, bottom - top);
      for (const [i, point] of points.entries()) {
        const height = bottom - y(point.calls);
        if (!height) continue;
        ctx.beginPath();
        ctx.roundRect(x(i) - columnWidth / 2, bottom - height, columnWidth, height, [2, 2, 0, 0]);
        ctx.fillStyle = i === index ? '#0b3b3c' : '#bdd3ce';
        ctx.fill();
      }

      ctx.beginPath();
      points.forEach((point, i) => i === 0 ? ctx.moveTo(x(i), y(point.chats)) : ctx.lineTo(x(i), y(point.chats)));
      ctx.strokeStyle = '#f2924a';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(selectedX, y(selected.chats), 4, 0, Math.PI * 2);
      ctx.fillStyle = '#f2924a';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.stroke();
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
          <div className="mt-2 flex gap-4 text-xs text-ink-muted">
            <span><i style={{ background: '#0b3b3c' }} />Calls</span>
            <span><i className="vh-line-key" />Chats</span>
          </div>
        </div>
        {days.length > 7 && <div className="vh-segment" aria-label="Chart range">
          {[7, 30, 90].filter((n) => n <= days.length).map((n) => <button type="button" key={n} aria-pressed={range === n} onClick={() => { setRange(n); setCursor(undefined); }}>{n}D</button>)}
        </div>}
      </div>
      {selected && <div className="vh-chart-readout">
        <span>{selected.label}</span><span><b>{selected.calls}</b> calls</span><span><b>{selected.chats}</b> chats</span>
      </div>}
      <div className="flex gap-3">
        <div aria-hidden className="flex h-[208px] flex-col justify-between pb-[6px] pt-[5px] text-[10px] tabular-nums text-ink-muted">{[max, max * .75, max / 2, max / 4, 0].map((n) => <span key={n}>{n}</span>)}</div>
        <div className="min-w-0 flex-1">
          <canvas ref={canvas} aria-hidden className="block h-[208px] w-full touch-pan-y"
            onPointerMove={(event) => {
              if (event.pointerType === 'touch') return;
              const box = event.currentTarget.getBoundingClientRect();
              const position = (event.clientX - box.left - PLOT_INSET) / Math.max(1, box.width - PLOT_INSET * 2);
              setCursor(Math.max(0, Math.min(points.length - 1, Math.round(position * (points.length - 1)))));
            }} />
          <div className="flex justify-between text-[10px] text-ink-muted" aria-hidden>
            {points.filter((_, i) => i === 0 || i === points.length - 1 || i === Math.floor(points.length / 2)).map((p) => <span key={p.label}>{p.label}</span>)}
          </div>
          {points.length > 1 && <input className="vh-chart-slider" aria-label="Inspect interactions by day" aria-valuetext={selected && `${selected.label}, ${selected.calls} calls and ${selected.chats} chats`} type="range" min={0} max={points.length - 1} value={index} onChange={(event) => setCursor(Number(event.target.value))} />}
        </div>
      </div>
    </section>
  );
}
