'use client';

import { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';

/** A figure that counts up once when the page loads; the final text is in the HTML. */
export function CountUp({ value, prefix = '', suffix = '', decimals = 0 }: { value: number; prefix?: string; suffix?: string; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const format = (n: number) =>
    prefix + n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const obj = { n: 0 };
    const tween = gsap.to(obj, {
      n: value, duration: 1.1, ease: 'power3.out',
      onUpdate: () => { el.textContent = format(obj.n); },
    });
    return () => { tween.kill(); el.textContent = format(value); };
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  return <span ref={ref} className="tabular-nums">{format(value)}</span>;
}

/** Daily bars that grow from the baseline once on load, the last bar in the accent. */
export function Bars({ data, labels, height = 56, tone = 'light' }: { data: number[]; labels?: string[]; height?: number; tone?: 'light' | 'dark' }) {
  const ref = useRef<HTMLDivElement>(null);
  const max = Math.max(1, ...data);

  useLayoutEffect(() => {
    if (!ref.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bars = ref.current.querySelectorAll('[data-bar]');
    const t = gsap.fromTo(bars, { scaleY: 0 }, { scaleY: 1, duration: 0.7, ease: 'power3.out', stagger: 0.012, transformOrigin: 'bottom' });
    return () => { t.kill(); gsap.set(bars, { clearProps: 'transform' }); };
  }, [data.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={ref} className="flex items-end gap-[3px]" style={{ height }} role="img" aria-label={`Daily totals, last ${data.length} days, highest ${max}`}>
      {data.map((v, i) => (
        <div
          key={i}
          data-bar
          title={labels ? `${labels[i]}: ${v}` : String(v)}
          className={`flex-1 rounded-t-[3px] ${
            i === data.length - 1 ? 'bg-orange-500' : tone === 'dark' ? 'bg-white/25 hover:bg-white/45' : 'bg-teal-900/20 hover:bg-teal-900/40'
          }`}
          style={{ height: `${Math.max(v ? 6 : 2, (v / max) * 100)}%` }}
        />
      ))}
    </div>
  );
}
