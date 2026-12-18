import { describe, expect, it } from 'vitest';
import { createTokenBucket } from '@/lib/rate-limit';

function clock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe('token bucket', () => {
  it('allows a burst up to capacity, then rejects', () => {
    const c = clock();
    const bucket = createTokenBucket({ capacity: 5, refillPerSecond: 1, now: c.now });
    const results = Array.from({ length: 6 }, () => bucket.take('user-1'));
    expect(results.slice(0, 5).every((r) => r.allowed)).toBe(true);
    expect(results[5]!.allowed).toBe(false);
  });

  it('refills over time and reports how long to wait', () => {
    const c = clock();
    const bucket = createTokenBucket({ capacity: 2, refillPerSecond: 2, now: c.now });
    bucket.take('k'); bucket.take('k');
    const denied = bucket.take('k');
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterMs).toBe(500); // one token at 2 per second
    c.advance(500);
    expect(bucket.take('k').allowed).toBe(true);
  });

  it('never refills above capacity', () => {
    const c = clock();
    const bucket = createTokenBucket({ capacity: 3, refillPerSecond: 10, now: c.now });
    c.advance(60_000);
    expect(bucket.take('k').remaining).toBe(2);
  });

  it('keeps keys independent', () => {
    const c = clock();
    const bucket = createTokenBucket({ capacity: 1, refillPerSecond: 1, now: c.now });
    expect(bucket.take('a').allowed).toBe(true);
    expect(bucket.take('a').allowed).toBe(false);
    expect(bucket.take('b').allowed).toBe(true);
  });

  it('rejects invalid configuration', () => {
    expect(() => createTokenBucket({ capacity: 0, refillPerSecond: 1 })).toThrow(RangeError);
    expect(() => createTokenBucket({ capacity: 1, refillPerSecond: 0 })).toThrow(RangeError);
  });
});
