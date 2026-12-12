import { randomUUID } from 'node:crypto';
import { db } from './db';

/** A fixed window shared by all runtime instances. The database serializes concurrent updates to each key. */
export async function checkRateLimit(
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number }
): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - windowMs);
  const [bucket] = await db.$queryRaw<{ windowStart: Date; count: number }[]>`
    INSERT INTO "RateLimitBucket" ("id", "key", "windowStart", "count")
    VALUES (${randomUUID()}, ${key}, ${now}, 1)
    ON CONFLICT ("key") DO UPDATE SET
      "windowStart" = CASE
        WHEN "RateLimitBucket"."windowStart" <= ${cutoff} THEN EXCLUDED."windowStart"
        ELSE "RateLimitBucket"."windowStart"
      END,
      "count" = CASE
        WHEN "RateLimitBucket"."windowStart" <= ${cutoff} THEN 1
        ELSE "RateLimitBucket"."count" + 1
      END
    WHERE "RateLimitBucket"."windowStart" <= ${cutoff} OR "RateLimitBucket"."count" < ${limit}
    RETURNING "windowStart", "count"
  `;
  if (bucket) return { allowed: true };

  const existing = await db.rateLimitBucket.findUnique({ where: { key }, select: { windowStart: true } });
  const elapsed = existing ? now.getTime() - existing.windowStart.getTime() : windowMs;
  return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((windowMs - elapsed) / 1000)) };
}
