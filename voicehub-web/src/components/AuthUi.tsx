'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import gsap from 'gsap';
import { ArrowRight, CircleNotch, Eye, EyeSlash, type Icon } from '@phosphor-icons/react';

/** The small glass label above an auth heading, with a live dot. */
export function AuthEyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p data-auth-rise className="inline-flex items-center gap-2.5 rounded-full bg-white/[0.05] px-3.5 py-1.5 text-[13px] text-white/75 shadow-[inset_0_0_0_1px_rgba(255,255,255,.09)]">
      <span className="auth-pulse relative h-1.5 w-1.5 rounded-full bg-orange-500" />
      {children}
    </p>
  );
}

/** A field with its label above, an icon inside, and (for passwords) show/hide and a strength meter. */
export function AuthField({
  label, name, type = 'text', icon: IconC, autoComplete, required = true, minLength, hint, meter, value, onChange,
}: {
  label: string; name: string; type?: string; icon: Icon; autoComplete?: string; required?: boolean; minLength?: number;
  hint?: string; meter?: boolean; value?: string; onChange?: (v: string) => void;
}) {
  const [shown, setShown] = useState(false);
  const [local, setLocal] = useState('');
  const v = value ?? local;
  const isPassword = type === 'password';
  const strength = Math.min(4, (v.length >= 8 ? 1 : 0) + (/[A-Z]/.test(v) && /[a-z]/.test(v) ? 1 : 0) + (/\d/.test(v) ? 1 : 0) + (/[^A-Za-z0-9]/.test(v) || v.length >= 14 ? 1 : 0));
  const words = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'];

  return (
    <label data-auth-rise className="group block">
      <span className="mb-2 block text-[13.5px] font-medium text-white/80">{label}</span>
      <span className="relative block">
        <IconC size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/35 transition-colors group-focus-within:text-orange-500" />
        <input
          name={name}
          type={isPassword && shown ? 'text' : type}
          required={required}
          minLength={minLength}
          autoComplete={autoComplete}
          value={v}
          onChange={(e) => (onChange ? onChange(e.target.value) : setLocal(e.target.value))}
          className={`w-full pl-11 ${isPassword ? 'pr-12' : 'pr-4'}`}
        />
        {isPassword && (
          <button type="button" onClick={() => setShown((s) => !s)} aria-label={shown ? 'Hide password' : 'Show password'}
            className="absolute right-2.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white">
            {shown ? <EyeSlash size={17} /> : <Eye size={17} />}
          </button>
        )}
      </span>
      {meter && (
        <span className="mt-2.5 flex items-center gap-3" aria-live="polite">
          <span className="flex flex-1 gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <i key={i} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i < strength ? (strength <= 1 ? 'bg-[#ff8a72]' : strength === 2 ? 'bg-[#f7b27a]' : 'bg-orange-500') : 'bg-white/[0.08]'}`} />
            ))}
          </span>
          <span className="min-w-16 whitespace-nowrap text-right text-[12px] text-white/45">{v ? words[strength] : hint}</span>
        </span>
      )}
      {!meter && hint && <span className="mt-2 block text-[12px] text-white/45">{hint}</span>}
    </label>
  );
}

/** The main button: an arrow that slides on hover, a spinner while the form sends. */
export function AuthSubmit({ children, busyText, busy, onClick, type = 'submit' }: { children: React.ReactNode; busyText: string; busy?: boolean; onClick?: () => void; type?: 'submit' | 'button' }) {
  const { pending } = useFormStatus();
  const working = busy ?? pending;
  return (
    <button data-auth-rise type={type} onClick={onClick} disabled={working} className="btn-accent group/btn mt-2 h-[52px] w-full gap-2.5 text-[15px] disabled:cursor-wait disabled:opacity-80">
      {working ? <><CircleNotch size={17} className="animate-spin" />{busyText}</> : <>{children}<ArrowRight size={16} className="transition-transform group-hover/btn:translate-x-1" /></>}
    </button>
  );
}

/** Three quiet facts under the button, after a hairline. */
export function AuthFacts({ items }: { items: string[] }) {
  return (
    <ul data-auth-rise className="mt-7 flex flex-wrap gap-x-5 gap-y-2 border-t border-white/[0.07] pt-6 text-[12.5px] text-white/55">
      {items.map((t) => (
        <li key={t} className="inline-flex items-center gap-2">
          <span className="grid h-4 w-4 place-items-center rounded-full bg-orange-500/[0.14] text-[9px] text-orange-500 shadow-[inset_0_0_0_1px_rgba(242,146,74,.4)]">✓</span>{t}
        </li>
      ))}
    </ul>
  );
}

/** Rises the form in, line by line, once on load. */
export function AuthRise({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!ref.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.from('[data-auth-rise]', { y: 16, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.06, delay: 0.1, clearProps: 'transform' });
    }, ref);
    return () => ctx.revert();
  }, []);
  return <div ref={ref}>{children}</div>;
}
