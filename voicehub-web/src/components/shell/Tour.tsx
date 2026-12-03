'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft, ArrowRight, X, Gauge, SquaresFour, HandWaving, ChatsCircle, PhoneCall, Robot,
  ChartLineUp, ClockCounterClockwise, MagnifyingGlass, Sparkle, type Icon,
} from '@phosphor-icons/react';

export const OPEN_TOUR = 'voicehub:open-tour';
const SEEN_KEY = 'voicehub-tour-seen';

type Step =
  | { splash: 'welcome' | 'finish' }
  | { href: string; target: string; icon: Icon; title: string; body: string; desktop?: boolean; splash?: undefined };

const STEPS: Step[] = [
  { splash: 'welcome' },
  { href: '/dashboard', target: '[data-tour="dash-hero"]', icon: Gauge, title: 'Your day at a glance', body: 'Calls and chats this month, how many the agents finished without a person, and what is waiting for your team. The bars show the last 30 days.' },
  { href: '/dashboard', target: '[data-tour="sidebar"]', icon: SquaresFour, title: 'Everything in one menu', body: 'Conversations, calls, tickets and analytics sit at the top. An orange count on a menu item means something there is waiting for you.', desktop: true },
  { href: '/dashboard', target: '[data-tour="needs-you"]', icon: HandWaving, title: 'Who is waiting for a person', body: 'When an agent hands over, the customer lands here with the reason. Open one to read the thread and reply.' },
  { href: '/dashboard/conversations', target: '[data-tour="conversations"]', icon: ChatsCircle, title: 'Every WhatsApp and web chat thread', body: 'Replying takes the thread off the AI. Use a saved reply for common answers, then hand it back to the AI or close it.' },
  { href: '/dashboard/calls', target: '[data-tour="calls"]', icon: PhoneCall, title: 'Calls with their transcripts', body: 'Every call with its length, cost and whether it was transferred. Open one to read the whole conversation and the ticket or lead it created.' },
  { href: '/dashboard/agents', target: '[data-tour="agents"]', icon: Robot, title: 'Your agents', body: 'Each agent has its prompt, voice, knowledge base, tools and keyword auto-replies. One agent can answer calls, WhatsApp and web chat.' },
  { href: '/dashboard/analytics', target: '[data-tour="heatmap"]', icon: ChartLineUp, title: 'When customers get in touch', body: 'The busiest days and hours across calls and chats, so you know when to have people on hand for handovers.' },
  { href: '/dashboard/activity', target: '[data-tour="activity"]', icon: ClockCounterClockwise, title: 'Who did what', body: 'Every handover, reply, closed thread and agent change, with who did it and when.' },
  { href: '/dashboard', target: '[data-tour="search"]', icon: MagnifyingGlass, title: 'Find anything with ⌘K', body: 'Agents, tickets, leads and phone numbers from one search box, while the customer is still on the line.', desktop: true },
  { splash: 'finish' },
];

interface Rect { x: number; y: number; w: number; h: number }
const PAD = 8;

function measure(selector: string): Rect | null {
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const header = el.closest('main') ? document.querySelector('header') : null;
  const x = Math.max(0, r.left - PAD);
  const y = Math.max(header?.getBoundingClientRect().bottom ?? 0, r.top - PAD);
  const w = Math.min(window.innerWidth, r.right + PAD) - x;
  const h = Math.min(window.innerHeight, r.bottom + PAD) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

export default function Tour() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const onOpen = () => {
      window.clearTimeout(timer);
      setOpen(true);
    };
    window.addEventListener(OPEN_TOUR, onOpen);
    let seen = true;
    try { seen = localStorage.getItem(SEEN_KEY) === '1'; } catch { /* storage blocked: don't auto-open */ }
    const timer = seen || window.location.pathname === '/dashboard/demo' ? undefined : window.setTimeout(onOpen, 900);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(OPEN_TOUR, onOpen);
    };
  }, []);

  if (!mounted || !open) return null;
  return createPortal(
    <TourRun onClose={() => { try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* ignore */ } setOpen(false); }} />,
    document.body
  );
}

function TourRun({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const [phone] = useState(() => window.innerWidth < 1024);
  const steps = STEPS.filter((s) => s.splash || !(s.desktop && phone));
  const [i, setI] = useState(0);
  const step = steps[i];
  const real = steps.filter((s) => !s.splash);
  const n = step.splash ? 0 : real.indexOf(step) + 1;
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(0);
  const [viewport, setViewport] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const [spotlight, setSpotlight] = useState<{ step: Step; rect: Rect } | null>(null);
  const rect = !step.splash && pathname === step.href && spotlight?.step === step ? spotlight.rect : null;

  useEffect(() => {
    if (!step.splash && pathname !== step.href) router.push(step.href, { scroll: false });
  // Navigate once per step. Measurement waits for the destination to render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, router]);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const previouslyFocused = document.activeElement;
    card.querySelector('button')?.focus({ preventScroll: true });
    const observer = new ResizeObserver(() => setCardH(card.offsetHeight));
    observer.observe(card);
    setCardH(card.offsetHeight);
    const resize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', resize);
    return () => {
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus({ preventScroll: true });
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  useLayoutEffect(() => {
    setSpotlight(null);
    if (step.splash || pathname !== step.href) return;

    let frame: number;
    let target: Element | null = null;
    let previous: Rect | null = null;
    const update = () => {
      const element = document.querySelector(step.target);
      if (element !== target && element?.getClientRects().length) {
        target = element;
        if (element.closest('main')) element.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
      const nextRect = measure(step.target);
      if (nextRect?.x !== previous?.x || nextRect?.y !== previous?.y ||
          nextRect?.w !== previous?.w || nextRect?.h !== previous?.h) {
        setSpotlight(nextRect ? { step, rect: nextRect } : null);
        previous = nextRect;
      }
      frame = requestAnimationFrame(update);
    };
    update();
    return () => cancelAnimationFrame(frame);
  }, [step, pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        if (e.key === 'ArrowRight') next();
        else back();
      }
      if (e.key === 'Tab') {
        const controls = cardRef.current?.querySelectorAll<HTMLElement>('button, a[href]');
        if (!controls?.length) return;
        const edge = e.shiftKey ? controls[0] : controls[controls.length - 1];
        if (document.activeElement === edge || !cardRef.current?.contains(document.activeElement)) {
          e.preventDefault();
          (e.shiftKey ? controls[controls.length - 1] : controls[0]).focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const next = () => (i < steps.length - 1 ? setI(i + 1) : onClose());
  const back = () => i > 0 && setI(i - 1);

  // The card sits beside a narrow target, else under it, else above it, else
  // at the foot of the screen — using its measured height, so it never clips.
  let cardStyle: React.CSSProperties = { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' };
  if (!step.splash && rect) {
    const { w: vw, h: vh } = viewport;
    const w = Math.min(380, vw - 32), h = cardH || 280;
    const left = Math.min(Math.max(16, rect.x), vw - w - 16);
    const clampTop = (t: number) => Math.max(16, Math.min(t, vh - h - 16));
    if (rect.x + rect.w + w + 32 <= vw) cardStyle = { left: rect.x + rect.w + 16, top: clampTop(rect.y), width: w };
    else if (rect.x >= w + 32) cardStyle = { left: rect.x - w - 16, top: clampTop(rect.y), width: w };
    else if (rect.y + rect.h + 16 + h <= vh - 16) cardStyle = { left, top: rect.y + rect.h + 16, width: w };
    else if (rect.y - 16 - h >= 16) cardStyle = { left, top: rect.y - 16 - h, width: w };
    else cardStyle = { left: vw - w - 16, top: clampTop(vh - h - 16), width: w };
  }

  const StepIcon = step.splash ? Sparkle : step.icon;

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Product tour">
      {step.splash || !rect ? <div className="absolute inset-0 bg-teal-950/55" onClick={onClose} /> : <div className="absolute inset-0" onClick={onClose} />}
      {rect && (
        <div
          className="pointer-events-none absolute rounded-2xl ring-2 ring-orange-500"
          style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, boxShadow: '0 0 0 9999px rgba(6,26,27,0.55)' }}
        />
      )}
      <div ref={cardRef} className="absolute max-h-[calc(100dvh-32px)] w-[min(380px,calc(100vw-32px))] overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-pop" style={cardStyle}>
        <div className="flex items-start justify-between gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><StepIcon size={18} weight="duotone" /></span>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-ink-muted hover:bg-canvas" aria-label="Close the tour"><X size={16} /></button>
        </div>
        {step.splash === 'welcome' ? (
          <>
            <h2 className="mt-3 text-xl font-medium">A two-minute tour of VoiceHub</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">See where conversations land, how handovers reach your team, and where to build and measure your agents. Use the arrow keys to move.</p>
          </>
        ) : step.splash === 'finish' ? (
          <>
            <h2 className="mt-3 text-xl font-medium">That is the tour</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">Start the tour again from the question mark in the header, or explore a workspace filled with dummy data.</p>
            <Link href="/dashboard/demo" onClick={onClose} className="btn-accent mt-3"><Sparkle size={16} />Open demo mode</Link>
          </>
        ) : !step.splash && (
          <>
            <div aria-live="polite" className="mt-3 text-xs text-ink-muted">Step {n} of {real.length}</div>
            <h2 className="mt-0.5 text-lg font-medium">{step.title}</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">{step.body}</p>
          </>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1" aria-hidden>
            {real.map((_, k) => <span key={k} className={`h-1.5 rounded-full transition-all ${k + 1 === n ? 'w-5 bg-orange-500' : 'w-1.5 bg-line'}`} />)}
          </div>
          <div className="flex gap-2">
            {i > 0 && <button type="button" onClick={back} className="btn-ghost btn-sm"><ArrowLeft size={14} />Back</button>}
            <button type="button" onClick={next} className="btn-primary btn-sm">
              {step.splash === 'welcome' ? 'Start the tour' : step.splash === 'finish' ? 'Done' : 'Next'}{step.splash !== 'finish' && <ArrowRight size={14} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
