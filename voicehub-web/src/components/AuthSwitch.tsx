'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** Top-right of the auth pages: the other way in. */
export default function AuthSwitch() {
  const onSignUp = usePathname().startsWith('/signup');
  return (
    <p className="flex items-center text-[13.5px] text-white/55">
      <span className="hidden sm:inline">{onSignUp ? 'Already have an account?' : 'New to VoiceHub?'}</span>
      <Link href={onSignUp ? '/signin' : '/signup'} className="sm:ml-2.5 inline-flex items-center rounded-full bg-white/[0.05] px-3.5 py-1.5 font-medium text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.1)] transition hover:bg-white/[0.09] hover:shadow-[inset_0_0_0_1px_rgba(242,146,74,.45)]">
        {onSignUp ? 'Sign in' : 'Start free trial'}
      </Link>
    </p>
  );
}
