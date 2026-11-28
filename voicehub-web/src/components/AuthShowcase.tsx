'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';

const TURNS = [
  { who: 'Caller', text: 'Hi, where is my order 4471?' },
  { who: 'Agent', text: 'It left our Midrand depot this morning and arrives tomorrow before 17:00.' },
  { who: 'Caller', text: 'Can it come to my office in Sandton instead?' },
  { who: 'Agent', text: 'Done. I have changed the address and sent you a confirmation on WhatsApp.' },
];
const ACTIONS = ['Order looked up', 'Address updated', 'WhatsApp sent'];

/**
 * The sign-in and sign-up pages' live call: the same story as the landing
 * page's hero console, replayed on a loop. Fully written out in the markup,
 * so it reads correctly before the script runs and under reduced motion.
 */
export default function AuthShowcase() {
  const root = useRef<HTMLDivElement>(null);
  const timer = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let secs = 102;
    const id = setInterval(() => {
      secs++;
      if (timer.current) timer.current.textContent = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      const turns = gsap.utils.toArray<HTMLElement>('[data-turn]');
      const actions = gsap.utils.toArray<HTMLElement>('[data-action]');
      gsap.from('[data-card]', { y: 40, opacity: 0, rotateX: 8, transformPerspective: 1200, duration: 1.2, ease: 'power4.out', delay: 0.2 });
      gsap.fromTo('[data-float]', { y: 24, opacity: 0, scale: 0.94 }, { y: 0, opacity: 1, scale: 1, duration: 1, ease: 'back.out(1.6)', delay: 1.1, stagger: 0.25 });
      gsap.to('[data-float]', { y: -8, duration: 3, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 2.4, stagger: 0.6 });
      gsap.to('[data-aura]', { scale: 1.12, opacity: 0.75, duration: 4, ease: 'sine.inOut', yoyo: true, repeat: -1 });

      const play = () => {
        const tl = gsap.timeline({ onComplete: () => { gsap.delayedCall(3, reset); } });
        turns.forEach((t, i) => {
          const p = t.querySelector('p')!;
          tl.fromTo(t, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, i === 0 ? 0.3 : '+=0.35');
          if (TURNS[i].who === 'Agent') {
            const full = TURNS[i].text, o = { n: 0 };
            tl.add(() => { p.textContent = ''; }, '<').to(o, { n: full.length, duration: full.length / 42, ease: 'none', onUpdate: () => { p.textContent = full.slice(0, Math.round(o.n)); } }, '<0.1');
            (i === 1 ? [actions[0]] : [actions[1], actions[2]]).forEach((a, k) =>
              tl.fromTo(a, { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(2)' }, k === 0 ? '-=0.2' : '+=0.25'));
          }
        });
      };
      const reset = () => { gsap.to([...turns, ...actions], { opacity: 0, duration: 0.5, onComplete: play }); };
      gsap.set([...turns, ...actions], { opacity: 0 });
      gsap.delayedCall(1.2, play);
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <div ref={root} className="relative mx-auto w-full max-w-[460px]" aria-label="A live call: the VoiceHub agent finds a caller's order and updates the delivery address" role="img">
      <div data-aura aria-hidden className="pointer-events-none absolute -inset-16 rounded-full bg-[radial-gradient(closest-side,rgba(242,146,74,.28),rgba(242,146,74,.06)_55%,transparent_75%)] blur-2xl" />
      <div data-card className="relative rounded-[24px] bg-[linear-gradient(170deg,rgba(14,44,45,.9),rgba(6,24,25,.92))] p-6 shadow-[inset_0_0_0_1px_rgba(255,255,255,.09),inset_0_1px_0_rgba(255,255,255,.12),0_40px_80px_-30px_rgba(0,0,0,.75)] backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <span aria-hidden className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full shadow-[0_0_0_1px_rgba(242,146,74,.5),0_0_24px_rgba(242,146,74,.45)]">
            <i className="auth-orb absolute -inset-[30%] bg-[conic-gradient(from_0deg,#f2924a,#0f4a4b,#f7c79c,#0b3b3c,#f2924a)] blur-[6px]" />
          </span>
          <div className="min-w-0 leading-tight">
            <div className="text-[15px] font-medium">Front desk agent</div>
            <div className="text-[13px] text-white/55">On a call with Sipho Ndlovu</div>
          </div>
          <span className="ml-auto inline-flex items-center gap-2 rounded-full bg-white/[0.06] px-2.5 py-1 font-mono text-xs text-white/80">
            <i className="auth-rec h-1.5 w-1.5 rounded-full bg-[#ff6b5a]" /><span ref={timer}>01:42</span>
          </span>
        </div>
        <div aria-hidden className="my-4 flex h-8 items-center gap-[3px]">
          {Array.from({ length: 34 }, (_, n) => (
            <i key={n} className="auth-bar h-full flex-1 rounded-sm bg-gradient-to-b from-[#f7b27a] to-[#f2924a]" style={{ animationDelay: `${-((n * 37) % 100) / 100 * 1.1}s` }} />
          ))}
        </div>
        <ol className="grid gap-3">
          {TURNS.map((t) => (
            <li key={t.text} data-turn className={t.who === 'Agent' ? 'border-l-2 border-orange-500/70 pl-3' : ''}>
              <span className="mb-0.5 block text-[11.5px] text-white/45">{t.who}</span>
              <p className={`text-[14.5px] leading-relaxed ${t.who === 'Agent' ? 'text-white' : 'text-white/70'}`}>{t.text}</p>
            </li>
          ))}
        </ol>
        <ul className="mt-4 flex flex-wrap gap-2 border-t border-white/[0.08] pt-3.5">
          {ACTIONS.map((a) => (
            <li key={a} data-action className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/[0.12] px-2.5 py-1 text-[12.5px] shadow-[inset_0_0_0_1px_rgba(242,146,74,.3)]">
              <span className="grid h-3 w-3 place-items-center rounded-full bg-orange-500 text-[8px] text-teal-950">✓</span>{a}
            </li>
          ))}
        </ul>
      </div>
      <div data-float className="absolute -right-6 -top-16 hidden w-56 rounded-2xl bg-teal-950/85 p-3.5 shadow-[inset_0_0_0_1px_rgba(255,255,255,.1),0_24px_50px_-24px_rgba(0,0,0,.8)] backdrop-blur-lg xl:block">
        <div className="flex justify-between text-[12px] text-white/55"><span className="inline-flex items-center gap-1.5 text-white/80"><i className="h-1.5 w-1.5 rounded-full bg-orange-500" />Ticket raised</span><span>now</span></div>
        <div className="mt-1 text-[14px] font-medium">Refund request, order 2281</div>
      </div>
      <div data-float className="absolute -bottom-8 -right-8 hidden items-center gap-2.5 rounded-2xl bg-teal-950/85 p-3 pr-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,.1),0_24px_50px_-24px_rgba(0,0,0,.8)] backdrop-blur-lg xl:flex">
        <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[linear-gradient(140deg,#f7b27a,#f2924a)] text-sm text-teal-950">✓</span>
        <div className="leading-tight"><div className="text-[14px] font-medium">Handed to your team</div><div className="text-[12px] text-white/55">With a summary of the call</div></div>
      </div>
    </div>
  );
}
