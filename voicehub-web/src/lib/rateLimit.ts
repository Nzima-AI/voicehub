import { db } from './db';

/**
 * Fixed-window rate limit backed by Postgres — correct across Vercel's
 * serverless instances/regions, unlike an in-memory Map which resets on
 * every cold start and doesn't share state between concurrent invocations.
 *
 * Returns { allowed: true } or { allowed: false, retryAfterSeconds }.
 */
export async function checkRateLimit(
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number }
): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  const now = new Date();

  const bucket = await db.rateLimitBucket.findUnique({ where: { key } });

  if (!bucket || now.getTime() - bucket.windowStart.getTime() > windowMs) {
    // No bucket yet, or the previous window has expired — start a fresh one.
    await db.rateLimitBucket.upsert({
      where: { key },
      create: { key, windowStart: now, count: 1 },
      update: { windowStart: now, count: 1 },
    });
    return { allowed: true };
  }

  if (bucket.count >= limit) {
    const retryAfterSeconds = Math.ceil((windowMs - (now.getTime() - bucket.windowStart.getTime())) / 1000);
    return { allowed: false, retryAfterSeconds };
  }

  await db.rateLimitBucket.update({ where: { key }, data: { count: bucket.count + 1 } });
  return { allowed: true };
}
