import { describe, expect, it } from 'vitest';
import { buildIndex, idf, search, tokenize } from '../src/lib/inverted-index';

const docs = [
  { id: 'a', text: 'Retry with full jitter to avoid retry storms' },
  { id: 'b', text: 'Circuit breaker: open after repeated failures' },
  { id: 'c', text: 'Retry retry retry until the budget is spent' },
  { id: 'd', text: 'A long note about caching, eviction, TTL, stampedes, retries and more, plus a lot of unrelated filler words so the length grows' },
];

describe('analyzer', () => {
  it('lowercases, splits on punctuation and drops stopwords', () => {
    expect(tokenize('The Circuit-breaker: open, after FAILURES!')).toEqual(['circuit', 'breaker', 'open', 'after', 'failures']);
  });
});

describe('postings', () => {
  it('maps each term to the documents and frequencies that contain it', () => {
    const idx = buildIndex(docs);
    // doc a says "Retry" and "retry", so its frequency is 2 after lowercasing.
    expect(idx.postings.get('retry')).toEqual(new Map([['a', 2], ['c', 3]]));
    expect(idx.postings.get('breaker')).toEqual(new Map([['b', 1]]));
    expect(idx.postings.has('kubernetes')).toBe(false);
  });
});

describe('BM25 ranking', () => {
  it('returns nothing for a term the index has never seen', () => {
    expect(search(buildIndex(docs), 'kubernetes')).toEqual([]);
  });

  it('ranks a rare term above a common one (idf)', () => {
    expect(idf(4, 1)).toBeGreaterThan(idf(4, 3));
    const hits = search(buildIndex(docs), 'breaker retry');
    expect(hits[0]!.id).toBe('b');
  });

  it('saturates term frequency: three occurrences do not score three times one', () => {
    const idx = buildIndex([
      { id: 'one', text: 'retry plus filler words here' },
      { id: 'three', text: 'retry retry retry plus filler words here' },
    ]);
    const [three, one] = [search(idx, 'retry').find((h) => h.id === 'three')!, search(idx, 'retry').find((h) => h.id === 'one')!];
    expect(three.score / one.score).toBeLessThan(3);
    expect(three.score).toBeGreaterThan(one.score);
  });

  it('penalises long documents with the same term frequency (length normalisation)', () => {
    const idx = buildIndex([
      { id: 'short', text: 'retry budget' },
      { id: 'long', text: 'retry budget ' + Array.from({ length: 40 }, (_, i) => `filler${i}`).join(' ') },
    ]);
    const hits = search(idx, 'retry');
    expect(hits[0]!.id).toBe('short');
  });

  it('with b = 0 the length has no effect, so the two equal-tf documents tie on score', () => {
    const idx = buildIndex([
      { id: 'short', text: 'retry' },
      { id: 'long', text: 'retry ' + Array.from({ length: 40 }, (_, i) => `filler${i}`).join(' ') },
    ]);
    const hits = search(idx, 'retry', { b: 0 });
    expect(hits[0]!.score).toBeCloseTo(hits[1]!.score, 10);
  });

  it('respects the limit', () => {
    expect(search(buildIndex(docs), 'retry', { limit: 1 })).toHaveLength(1);
  });
});
