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
      const top = 34, bottom = height - 6;
      const x = (i: number) => PLOT_INSET + i * (width - PLOT_INSET * 2) / Math.max(points.length - 1, 1);
      const y = (n: number) => bottom - (bottom - top) * n / max;
      const columnWidth = Math.max(3, Math.min(34, (width - PLOT_INSET * 2) / points.length * .72));
      const radius = Math.min(10, columnWidth / 2);
      if (!selected) return;

      // soft grey columns, the chosen day hatched in the accent
      const hatch = document.createElement('canvas');
      hatch.width = hatch.height = 8;
      const h = hatch.getContext('2d');
      if (h) {
        h.fillStyle = 'rgba(242, 146, 74, .12)';
        h.fillRect(0, 0, 8, 8);
        h.strokeStyle = 'rgba(242, 146, 74, .75)';
        h.lineWidth = 1.6;
        h.beginPath(); h.moveTo(-2, 10); h.lineTo(10, -2); h.moveTo(-2, 2); h.lineTo(2, -2); h.moveTo(6, 10); h.lineTo(10, 6); h.stroke();
      }
      const pattern = h ? ctx.createPattern(hatch, 'repeat') : null;
      for (const [i, point] of points.entries()) {
        const barTop = y(Math.max(point.calls, max * .04));
        const left = x(i) - columnWidth / 2;
        ctx.beginPath();
        ctx.roundRect(left, barTop, columnWidth, bottom - barTop, [radius, radius, 4, 4]);
        if (i === index && pattern) {
          ctx.fillStyle = pattern;
        } else {
          const fade = ctx.createLinearGradient(0, barTop, 0, bottom);
          fade.addColorStop(0, '#dcdedd');
          fade.addColorStop(1, '#f1f2f1');
          ctx.fillStyle = fade;
        }
        ctx.fill();
        if (point.calls) {
          ctx.beginPath();
          ctx.arc(x(i), barTop, Math.min(3.5, columnWidth / 3), 0, Math.PI * 2);
          ctx.fillStyle = i === index ? '#f2924a' : '#0b3b3c';
          ctx.fill();
        }
      }

      // chats as a dotted line in the accent
      ctx.save();
      ctx.setLineDash([2, 4]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      points.forEach((point, i) => i === 0 ? ctx.moveTo(x(i), y(point.chats)) : ctx.lineTo(x(i), y(point.chats)));
      ctx.strokeStyle = '#f2924a';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();

      // the value bubble above the chosen day
      const selectedX = x(index);
      const label = String(selected.calls);
      ctx.font = '500 12px Outfit, system-ui, sans-serif';
      const bubbleW = Math.max(30, ctx.measureText(label).width + 18);
      const bubbleY = y(Math.max(selected.calls, max * .04)) - 32;
      const bubbleX = Math.min(Math.max(selectedX - bubbleW / 2, 0), width - bubbleW);
      ctx.beginPath();
      ctx.roundRect(bubbleX, bubbleY, bubbleW, 22, 11);
      ctx.fillStyle = '#0b3b3c';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bubbleX + bubbleW / 2, bubbleY + 11.5);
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
            <span><i style={{ background: '#d9dbda' }} />Calls</span>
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
        <div className="min-w-0 flex-1">
          <canvas ref={canvas} aria-hidden className="block h-[228px] w-full touch-pan-y"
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
