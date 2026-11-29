import { NextResponse } from 'next/server';
import { NotConfiguredError } from './integrations';

/**
 * Several routes were doing `NextResponse.json({ error: String(err) })` —
 * convenient while building, but a production liability: upstream error
 * text (Twilio, Apollo, Prisma) can carry internal details that shouldn't
 * reach a browser — stack fragments, internal hostnames, sometimes partial
 * request payloads. Logs the full error server-side (visible in Vercel's
 * function logs) and returns only a generic, safe message to the caller.
 */
export function safeErrorResponse(err: unknown, fallbackMessage: string, status = 502) {
  // A missing key is ours to explain, not an upstream detail to hide.
  if (err instanceof NotConfiguredError) {
    return NextResponse.json({ error: err.message, notConfigured: err.integration }, { status: 503 });
  }
  console.error(`[api-error] ${fallbackMessage}:`, err);
  return NextResponse.json({ error: fallbackMessage }, { status });
}
