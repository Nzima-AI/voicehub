'use client';

import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import gsap from 'gsap';

/** Blocks that rise into place, in reading order, when a page opens. */
const BLOCKS = [
  '.vh-page-heading', '[data-rise]', '.vh-metric', '.vh-traffic', '.vh-surface', '.vh-board-column',
  '.vh-account-card', '.vh-review', '.vh-history', '.vh-docs-card', '.vh-docs-title', '.vh-docs-lead',
  '.vh-prose', '.vh-docs-nav', '.panel', '.data-table', '.vh-tab',
].join(',');
/** Rows inside those blocks: a quicker second wave. */
const ROWS = ['.vh-desk-row', '.vh-queue-link', '.vh-member', '.vh-bcard', '.data-table tbody tr', '.vh-docs-nav li', '.vh-review-facts > div'].join(',');
/** Cards that carry the pointer light. */
const GLOW = '.vh-metric, .vh-docs-card, .vh-bcard-body, .vh-account-card, .vh-traffic, .vh-library article';

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Count a figure up from zero, keeping its prefix, grouping and decimals ("R1,240.50", "81%"). */
function countUp(el: HTMLElement) {
  const text = el.textContent ?? '';
  const match = text.match(/^([^\d-]*)(-?[\d\s,]*\d(?:\.\d+)?)(.*)$/);
  if (!match) return null;
  const [, prefix, digits, suffix] = match;
  const target = Number(digits.replace(/[\s,]/g, ''));
  if (!Number.isFinite(target) || target === 0) return null;
  const decimals = digits.includes('.') ? digits.split('.')[1].length : 0;
  const grouped = /[\s,]/.test(digits);
  const format = (n: number) => {
    const fixed = n.toFixed(decimals);
    const [whole, frac] = fixed.split('.');
    const w = grouped ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : whole;
    return prefix + w + (frac ? '.' + frac : '') + suffix;
  };
  const state = { n: 0 };
  return gsap.to(state, { n: target, duration: 1.2, ease: 'power3.out', onUpdate: () => { el.textContent = format(state.n); }, onComplete: () => { el.textContent = text; } });
}

/**
 * The dashboard's motion layer: entrances on every page and navigation,
 * figures that count up, charts that draw in, a light that follows the
 * pointer across cards, and primary buttons that lean toward the cursor.
 * Everything is skipped when the visitor prefers reduced motion.
 */
/** Reports the query string, so a tab or filter change replays the entrance. Kept in its own
 *  Suspense boundary so static pages still render their content on the server. */
function SearchWatcher({ onChange }: { onChange: (value: string) => void }) {
  const search = useSearchParams().toString();
  useEffect(() => onChange(search), [search, onChange]);
  return null;
}

export default function PageMotion({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  // start from the address already in the bar, so the first load plays once
  const [search, setSearch] = useState(() => (typeof window === 'undefined' ? '' : window.location.search.slice(1)));

  // entrances, on every page and every view change
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduce()) return;
    const ctx = gsap.context(() => {
      const all = Array.from(el.querySelectorAll<HTMLElement>(BLOCKS));
      // only the outermost of nested matches moves, so nothing animates twice
      const blocks = all.filter((node) => !all.some((other) => other !== node && other.contains(node))).slice(0, 24);
      gsap.fromTo(blocks, { y: 22, opacity: 0 }, { y: 0, opacity: 1, duration: 0.75, ease: 'power3.out', stagger: 0.05, clearProps: 'transform,opacity' });

      const rows = Array.from(el.querySelectorAll<HTMLElement>(ROWS)).slice(0, 40);
      if (rows.length) gsap.fromTo(rows, { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power2.out', stagger: 0.025, delay: 0.25, clearProps: 'transform,opacity' });

      // figures the CountUp component already animates are left to it
      el.querySelectorAll<HTMLElement>('.vh-metric strong, .vh-account-facts dd, .vh-queue-lead strong').forEach((n) => { if (!n.querySelector('.tabular-nums')) countUp(n); });

      const canvas = el.querySelectorAll('.vh-traffic canvas');
      if (canvas.length) gsap.fromTo(canvas, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.1, ease: 'expo.out', delay: 0.2, clearProps: 'clipPath' });

      const segments = el.querySelectorAll('.vh-distribution span');
      if (segments.length) gsap.fromTo(segments, { scaleX: 0 }, { scaleX: 1, transformOrigin: 'left center', duration: 0.9, ease: 'power3.out', stagger: 0.12, delay: 0.3, clearProps: 'transform' });

      const cells = el.querySelectorAll('.vh-heatmap td');
      if (cells.length) gsap.fromTo(cells, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: 'back.out(1.8)', stagger: { each: 0.008, grid: 'auto', from: 'start' }, delay: 0.35, clearProps: 'transform,opacity' });

      const wave = el.querySelectorAll('.vh-wavetrack i');
      if (wave.length) gsap.fromTo(wave, { scaleY: 0.1 }, { scaleY: 1, duration: 0.6, ease: 'power3.out', stagger: 0.004, delay: 0.3, clearProps: 'transform' });
    }, el);
    return () => ctx.revert();
  }, [pathname, search]);

  // pointer light on cards and the lean of primary buttons, by delegation
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduce() || !window.matchMedia('(pointer: fine)').matches) return;
    let leaning: HTMLElement | null = null;
    const move = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      const card = target.closest<HTMLElement>(GLOW);
      if (card) {
        const box = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - box.left}px`);
        card.style.setProperty('--my', `${e.clientY - box.top}px`);
        card.classList.add('vh-lit');
      }
      const button = target.closest<HTMLElement>('.btn-accent, .vh-replay, .vh-bcard-go, .vh-round');
      if (button !== leaning && leaning) { gsap.to(leaning, { x: 0, y: 0, duration: 0.5, ease: 'elastic.out(1, 0.4)' }); leaning = null; }
      if (button && !button.closest('form')) {
        const box = button.getBoundingClientRect();
        leaning = button;
        gsap.to(button, { x: (e.clientX - box.left - box.width / 2) * 0.18, y: (e.clientY - box.top - box.height / 2) * 0.25, duration: 0.35, ease: 'power3.out' });
      }
    };
    const leave = (e: PointerEvent) => {
      const card = (e.target as HTMLElement).closest?.(GLOW);
      if (card && !card.contains(e.relatedTarget as Node)) card.classList.remove('vh-lit');
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerout', leave);
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerout', leave); };
  }, []);

  return (
    <div ref={root} className="vh-motion-root contents">
      <Suspense fallback={null}><SearchWatcher onChange={setSearch} /></Suspense>
      {children}
    </div>
  );
}
