import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Observability primitives for the lesson lab. Each one matches a Prometheus or OpenTelemetry idea,
 * written small enough to read: a histogram with cumulative buckets, a quantile estimate that
 * interpolates inside the bucket (as histogram_quantile does), a label guard against cardinality
 * explosions, JSON logs that carry the trace id, and the burn-rate arithmetic behind SLO alerts.
 */

export type Histogram = {
  observe(value: number): void;
  count(): number;
  sum(): number;
  /** Cumulative count for each finite upper bound, plus the total under +Inf. */
  buckets(): { le: string; count: number }[];
  /** Estimate of the q-quantile (0 to 1) by linear interpolation inside the bucket that holds it. */
  quantile(q: number): number;
  /** Prometheus text exposition lines for this histogram. */
  expose(name: string): string;
};

export function createHistogram(bounds: number[]): Histogram {
  const sorted = [...bounds].sort((a, b) => a - b);
  const perBucket = new Array<number>(sorted.length + 1).fill(0); // last slot is +Inf
  let total = 0;
  let sumValue = 0;

  const cumulative = () => {
    const out: number[] = [];
    let acc = 0;
    for (const n of perBucket) {
      acc += n;
      out.push(acc);
    }
    return out;
  };

  return {
    observe(value) {
      total++;
      sumValue += value;
      const i = sorted.findIndex((b) => value <= b);
      perBucket[i === -1 ? sorted.length : i]!++;
    },
    count: () => total,
    sum: () => sumValue,
    buckets() {
      const cum = cumulative();
      return [...sorted.map((b, i) => ({ le: String(b), count: cum[i]! })), { le: '+Inf', count: cum[sorted.length]! }];
    },
    quantile(q) {
      if (q < 0 || q > 1) throw new RangeError('q must be between 0 and 1');
      if (total === 0) return Number.NaN;
      const rank = q * total;
      const cum = cumulative();
      const i = cum.findIndex((c) => c >= rank);
      if (i === sorted.length) return sorted[sorted.length - 1]!; // in +Inf: the best answer is the last bound
      const lower = i === 0 ? 0 : sorted[i - 1]!;
      const upper = sorted[i]!;
      const before = i === 0 ? 0 : cum[i - 1]!;
      const inBucket = cum[i]! - before;
      return lower + ((rank - before) / inBucket) * (upper - lower);
    },
    expose(name) {
      const lines = this.buckets().map((b) => `${name}_bucket{le="${b.le}"} ${b.count}`);
      lines.push(`${name}_sum ${sumValue}`, `${name}_count ${total}`);
      return lines.join('\n');
    },
  };
}

/**
 * Keeps a labelled counter from growing without bound. Each new combination of label values creates
 * a series; past `maxSeries` the extra values are folded into one overflow series.
 */
export function createCounterWithGuard(maxSeries: number) {
  const counts = new Map<string, number>();
  let overflowed = 0;
  return {
    inc(labels: Record<string, string>) {
      const key = JSON.stringify(Object.entries(labels).sort());
      if (!counts.has(key) && counts.size >= maxSeries) {
        overflowed++;
        counts.set('{"overflow"}', (counts.get('{"overflow"}') ?? 0) + 1);
        return;
      }
      counts.set(key, (counts.get(key) ?? 0) + 1);
    },
    series: () => counts.size,
    overflowed: () => overflowed,
  };
}

/* Trace context: a request's trace id follows its async work without being passed as an argument. */
const traceStore = new AsyncLocalStorage<{ traceId: string }>();

export function runWithTrace<T>(traceId: string, fn: () => T): T {
  return traceStore.run({ traceId }, fn);
}

export function currentTraceId(): string | undefined {
  return traceStore.getStore()?.traceId;
}

export type LogLine = { level: 'info' | 'error'; msg: string; trace_id?: string; [k: string]: unknown };

/** One JSON object per line, with the current trace id when there is one. */
export function logLine(sink: (line: string) => void, level: LogLine['level'], msg: string, fields: Record<string, unknown> = {}) {
  const trace_id = currentTraceId();
  sink(JSON.stringify({ level, msg, ...(trace_id ? { trace_id } : {}), ...fields }));
}

/**
 * Burn rate: how many times faster than allowed the error budget is being spent. A rate of 1 spends
 * the budget exactly over the SLO window; 14.4 spends 2% of a 30-day budget in one hour.
 */
export function burnRate(errorRatio: number, sloTarget: number): number {
  if (sloTarget <= 0 || sloTarget >= 1) throw new RangeError('sloTarget must be between 0 and 1 exclusive');
  return errorRatio / (1 - sloTarget);
}
