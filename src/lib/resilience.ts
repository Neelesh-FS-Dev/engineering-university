/** Retry with exponential backoff and full jitter. Only errors the caller marks retryable are retried. */
export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  opts: {
    attempts: number;
    baseMs: number;
    maxMs: number;
    isRetryable: (err: unknown) => boolean;
    sleep?: (ms: number) => Promise<void>;
    random?: () => number;
  },
): Promise<T> {
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const random = opts.random ?? Math.random;
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= opts.attempts || !opts.isRetryable(err)) throw err;
      const cap = Math.min(opts.maxMs, opts.baseMs * 2 ** (attempt - 1));
      await sleep(Math.floor(random() * cap)); // full jitter: spread retries from many clients
    }
  }
}

/** Reject if the promise does not settle within ms. The underlying work is not cancelled here. */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

/** Circuit breaker: closed -> open after repeated failures -> half-open after a cool-down -> closed on success. */
export function createCircuitBreaker(opts: { failureThreshold: number; resetMs: number; now?: () => number }) {
  const now = opts.now ?? Date.now;
  let state: 'closed' | 'open' | 'half-open' = 'closed';
  let failures = 0;
  let openedAt = 0;

  return {
    get state() {
      if (state === 'open' && now() - openedAt >= opts.resetMs) state = 'half-open';
      return state;
    },
    async call<T>(fn: () => Promise<T>): Promise<T> {
      if (this.state === 'open') throw new Error('circuit open: failing fast');
      try {
        const result = await fn();
        failures = 0;
        state = 'closed';
        return result;
      } catch (err) {
        failures++;
        if (state === 'half-open' || failures >= opts.failureThreshold) {
          state = 'open';
          openedAt = now();
          failures = 0;
        }
        throw err;
      }
    },
  };
}
