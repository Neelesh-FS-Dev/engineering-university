import { describe, expect, it } from 'vitest';
import {
  burnRate,
  createCounterWithGuard,
  createHistogram,
  currentTraceId,
  logLine,
  runWithTrace,
} from '../src/lib/observability';

describe('histogram', () => {
  it('counts cumulatively per bucket, with +Inf holding the total', () => {
    const h = createHistogram([0.1, 0.5, 1]);
    for (const v of [0.05, 0.2, 0.2, 0.7, 3]) h.observe(v);
    expect(h.buckets()).toEqual([
      { le: '0.1', count: 1 },
      { le: '0.5', count: 3 },
      { le: '1', count: 4 },
      { le: '+Inf', count: 5 },
    ]);
    expect(h.count()).toBe(5);
    expect(h.sum()).toBeCloseTo(4.15, 10);
  });

  it('interpolates the quantile inside the bucket that holds it', () => {
    const h = createHistogram([0.1, 0.5, 1]);
    for (const v of [0.05, 0.2, 0.2, 0.7, 3]) h.observe(v);
    // rank = 0.5 * 5 = 2.5 falls in (0.1, 0.5]: 0.1 + (2.5 - 1) / 2 * 0.4 = 0.4
    expect(h.quantile(0.5)).toBeCloseTo(0.4, 10);
  });

  it('returns the last finite bound when the quantile falls in +Inf', () => {
    const h = createHistogram([0.1, 0.5, 1]);
    for (const v of [0.05, 0.2, 0.2, 0.7, 3]) h.observe(v);
    expect(h.quantile(0.99)).toBe(1);
  });

  it('is NaN with no observations and rejects q outside [0, 1]', () => {
    const h = createHistogram([1]);
    expect(Number.isNaN(h.quantile(0.5))).toBe(true);
    expect(() => h.quantile(1.5)).toThrow(RangeError);
  });

  it('exposes Prometheus text lines', () => {
    const h = createHistogram([0.1, 1]);
    h.observe(0.5);
    const text = h.expose('http_request_seconds');
    expect(text).toContain('http_request_seconds_bucket{le="0.1"} 0');
    expect(text).toContain('http_request_seconds_bucket{le="+Inf"} 1');
    expect(text).toContain('http_request_seconds_count 1');
  });
});

describe('label guard', () => {
  it('folds new label combinations into one overflow series past the limit', () => {
    const c = createCounterWithGuard(2);
    c.inc({ route: 'a' });
    c.inc({ route: 'b' });
    c.inc({ route: 'c' });
    c.inc({ route: 'd' });
    c.inc({ route: 'a' }); // existing series keeps counting, no overflow
    expect(c.series()).toBe(3); // a, b and the overflow series
    expect(c.overflowed()).toBe(2);
  });
});

describe('trace context', () => {
  it('carries the trace id across await without passing it as an argument', async () => {
    const lines: string[] = [];
    const sink = (l: string) => lines.push(l);
    await runWithTrace('trace-42', async () => {
      await new Promise((r) => setTimeout(r, 1));
      expect(currentTraceId()).toBe('trace-42');
      logLine(sink, 'info', 'charged', { amount: 10 });
    });
    expect(currentTraceId()).toBeUndefined();
    logLine(sink, 'error', 'outside any request');
    expect(JSON.parse(lines[0]!)).toEqual({ level: 'info', msg: 'charged', trace_id: 'trace-42', amount: 10 });
    expect(JSON.parse(lines[1]!)).toEqual({ level: 'error', msg: 'outside any request' });
  });
});

describe('burn rate', () => {
  it('is 1 when errors arrive exactly at the budget rate', () => {
    expect(burnRate(0.001, 0.999)).toBeCloseTo(1, 10);
  });
  it('is 14.4 when 1.44% of requests fail against a 99.9% target', () => {
    expect(burnRate(0.0144, 0.999)).toBeCloseTo(14.4, 10);
  });
  it('rejects targets of 0 or 1 because the budget would be zero or unbounded', () => {
    expect(() => burnRate(0.01, 1)).toThrow(RangeError);
    expect(() => burnRate(0.01, 0)).toThrow(RangeError);
  });
});
