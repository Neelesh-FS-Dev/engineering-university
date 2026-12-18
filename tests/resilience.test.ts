import { describe, expect, it } from 'vitest';
import { createCircuitBreaker, withRetry, withTimeout } from '@/lib/resilience';

const noSleep = async () => {};

describe('withRetry', () => {
  it('retries a retryable error until it succeeds', async () => {
    let calls = 0;
    const result = await withRetry(
      async () => { calls++; if (calls < 3) throw new Error('503'); return 'ok'; },
      { attempts: 5, baseMs: 10, maxMs: 100, isRetryable: () => true, sleep: noSleep, random: () => 0.5 },
    );
    expect(result).toBe('ok');
    expect(calls).toBe(3);
  });

  it('does not retry a non-retryable error', async () => {
    let calls = 0;
    await expect(
      withRetry(async () => { calls++; throw new Error('400 bad request'); },
        { attempts: 5, baseMs: 10, maxMs: 100, isRetryable: () => false, sleep: noSleep }),
    ).rejects.toThrow('400');
    expect(calls).toBe(1);
  });

  it('gives up after the attempt limit', async () => {
    let calls = 0;
    await expect(
      withRetry(async () => { calls++; throw new Error('down'); },
        { attempts: 4, baseMs: 10, maxMs: 100, isRetryable: () => true, sleep: noSleep }),
    ).rejects.toThrow('down');
    expect(calls).toBe(4);
  });

  it('keeps each jittered delay under the exponential cap', async () => {
    const delays: number[] = [];
    await expect(
      withRetry(async () => { throw new Error('x'); },
        { attempts: 5, baseMs: 100, maxMs: 350, isRetryable: () => true,
          sleep: async (ms) => { delays.push(ms); }, random: () => 0.999 }),
    ).rejects.toThrow();
    // caps: 100, 200, 350 (capped), 350; with random ~1 each delay is just under its cap
    expect(delays).toHaveLength(4);
    expect(delays[0]).toBeLessThan(100);
    expect(delays[1]).toBeLessThan(200);
    expect(delays[2]).toBeLessThan(350);
    expect(delays[3]).toBeLessThan(350);
  });
});

describe('withTimeout', () => {
  it('resolves when the work finishes in time', async () => {
    await expect(withTimeout(Promise.resolve(7), 50)).resolves.toBe(7);
  });

  it('rejects when the work takes too long', async () => {
    const slow = new Promise((r) => setTimeout(() => r('late'), 200));
    await expect(withTimeout(slow, 20)).rejects.toThrow('timed out after 20 ms');
  });
});

describe('circuit breaker', () => {
  function clock() {
    let t = 0;
    return { now: () => t, advance: (ms: number) => { t += ms; } };
  }

  it('opens after the failure threshold and fails fast', async () => {
    const c = clock();
    const cb = createCircuitBreaker({ failureThreshold: 2, resetMs: 1000, now: c.now });
    const fail = () => Promise.reject(new Error('db down'));
    await expect(cb.call(fail)).rejects.toThrow('db down');
    await expect(cb.call(fail)).rejects.toThrow('db down');
    expect(cb.state).toBe('open');
    await expect(cb.call(async () => 'never runs')).rejects.toThrow('circuit open');
  });

  it('moves to half-open after the cool-down and closes on success', async () => {
    const c = clock();
    const cb = createCircuitBreaker({ failureThreshold: 1, resetMs: 1000, now: c.now });
    await expect(cb.call(() => Promise.reject(new Error('x')))).rejects.toThrow();
    c.advance(999);
    expect(cb.state).toBe('open');
    c.advance(1);
    expect(cb.state).toBe('half-open');
    await expect(cb.call(async () => 'ok')).resolves.toBe('ok');
    expect(cb.state).toBe('closed');
  });

  it('reopens if the half-open trial fails', async () => {
    const c = clock();
    const cb = createCircuitBreaker({ failureThreshold: 1, resetMs: 500, now: c.now });
    await expect(cb.call(() => Promise.reject(new Error('x')))).rejects.toThrow();
    c.advance(500);
    await expect(cb.call(() => Promise.reject(new Error('still down')))).rejects.toThrow('still down');
    expect(cb.state).toBe('open');
  });
});
