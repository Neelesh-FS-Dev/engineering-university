/**
 * Token bucket: each key holds up to `capacity` tokens and refills at `refillPerSecond`.
 * A request spends one token. Bursts up to the capacity are allowed; sustained traffic is capped.
 * State is kept per key, in memory here; a shared deployment keeps it in Redis with an atomic script.
 */
export type BucketState = { tokens: number; updatedAt: number };

export type RateLimitResult = { allowed: boolean; remaining: number; retryAfterMs: number };

export function createTokenBucket(opts: { capacity: number; refillPerSecond: number; now?: () => number }) {
  const { capacity, refillPerSecond } = opts;
  if (capacity < 1 || refillPerSecond <= 0) throw new RangeError('capacity and refill rate must be positive');
  const now = opts.now ?? Date.now;
  const buckets = new Map<string, BucketState>();

  return {
    take(key: string, cost = 1): RateLimitResult {
      const t = now();
      const prev = buckets.get(key) ?? { tokens: capacity, updatedAt: t };
      const elapsedSec = Math.max(0, (t - prev.updatedAt) / 1000);
      const tokens = Math.min(capacity, prev.tokens + elapsedSec * refillPerSecond);

      if (tokens >= cost) {
        const next = tokens - cost;
        buckets.set(key, { tokens: next, updatedAt: t });
        return { allowed: true, remaining: Math.floor(next), retryAfterMs: 0 };
      }
      buckets.set(key, { tokens, updatedAt: t });
      const missing = cost - tokens;
      return { allowed: false, remaining: 0, retryAfterMs: Math.ceil((missing / refillPerSecond) * 1000) };
    },
    size: () => buckets.size,
  };
}
