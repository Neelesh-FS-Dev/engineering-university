import { describe, expect, it } from 'vitest';
import { addDays, dayOf, isDue, newCard, review } from '@/lib/sm2';
import { buildDeck } from '@/lib/flashcards';
import { addHighlight, keepValid, removeHighlight, MAX_HIGHLIGHT_CHARS, type Highlight } from '@/lib/highlights';
import { searchPalette, type PaletteItem } from '@/lib/palette';
import { filterLessons, filterScenarios, matchesAllTerms } from '@/lib/filters';
import { amdahlSpeedup, backoffWindow, dailyToPeakPerSecond, downtimeBudget, littlesLaw, poolSize } from '@/lib/labs';
import { simulateOrderSaga, statusesFrom } from '@/lib/saga-lab';
import { loadContent } from '@/lib/content';

const content = loadContent().lessons;

describe('SM-2 scheduling', () => {
  const today = '2026-12-18';

  it('spaces repeated good answers at 1, 6, 15 and 38 days with the default ease', () => {
    let state = newCard(today);
    const intervals: number[] = [];
    for (let i = 0; i < 4; i++) {
      state = review(state, 4, today);
      intervals.push(state.interval);
    }
    expect(intervals).toEqual([1, 6, 15, 38]);
    expect(state.ease).toBe(2.5);
    expect(state.due).toBe(addDays(today, 38));
  });

  it('restarts a lapsed card at one day and lowers ease for a hard answer', () => {
    let state = review(review(newCard(today), 4, today), 4, today);
    expect(state.reps).toBe(2);
    state = review(state, 0, today);
    expect(state).toMatchObject({ reps: 0, interval: 1, due: addDays(today, 1) });
    expect(state.ease).toBeCloseTo(1.7, 2);
    expect(review(newCard(today), 3, today).ease).toBe(2.36);
  });

  it('never lets ease fall below 1.3', () => {
    let state = newCard(today);
    for (let i = 0; i < 10; i++) state = review(state, 0, today);
    expect(state.ease).toBe(1.3);
  });

  it('rejects qualities outside 0 to 5', () => {
    expect(() => review(newCard(today), 6, today)).toThrow(RangeError);
    expect(() => review(newCard(today), 2.5, today)).toThrow(RangeError);
  });

  it('treats a card with no state as due, and a future card as not due', () => {
    expect(isDue(undefined, today)).toBe(true);
    expect(isDue({ ease: 2.5, interval: 6, reps: 2, due: '2026-12-24' }, today)).toBe(false);
    expect(isDue({ ease: 2.5, interval: 6, reps: 2, due: today }, today)).toBe(true);
  });

  it('uses UTC days so the schedule does not depend on the local time zone', () => {
    expect(dayOf(Date.UTC(2026, 11, 31, 23, 30))).toBe('2026-12-31');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('flashcards', () => {
  it('builds stable ids from quiz and interview questions', () => {
    const deck = buildDeck(content);
    const quizCount = content.reduce((n, l) => n + l.quiz.length, 0);
    const interviewCount = content.reduce((n, l) => n + l.interview.length, 0);
    expect(deck).toHaveLength(quizCount + interviewCount);
    expect(new Set(deck.map((c) => c.id)).size).toBe(deck.length);
    expect(deck[0]?.id).toBe('L001:q0');
    expect(deck[0]?.back).toContain(content[0]!.quiz[0]!.explanation);
    expect(deck[0]?.href).toBe('/learn/networking-browser/from-url-to-rendered-page');
  });
});

describe('highlights', () => {
  const h = (start: number, end: number): Highlight => ({ start, end, text: 'x'.repeat(end - start), at: 'now' });

  it('adds non-overlapping ranges in order and rejects overlaps, empty and oversized ranges', () => {
    let list: Highlight[] = [];
    let r = addHighlight(list, h(10, 20));
    expect(r.ok).toBe(true);
    list = r.list;
    r = addHighlight(list, h(0, 5));
    expect(r.ok && r.list.map((x) => x.start)).toEqual([0, 10]);
    list = r.list;
    expect(addHighlight(list, h(15, 25))).toMatchObject({ ok: false, reason: 'overlap' });
    expect(addHighlight(list, h(30, 30))).toMatchObject({ ok: false, reason: 'empty' });
    expect(addHighlight(list, h(100, 100 + MAX_HIGHLIGHT_CHARS + 1))).toMatchObject({ ok: false, reason: 'too-long' });
    expect(addHighlight(list, h(20, 25)).ok).toBe(true);
  });

  it('removes by start and drops highlights whose text no longer matches', () => {
    const text = 'DNS maps names to addresses.';
    const list: Highlight[] = [
      { start: 0, end: 3, text: 'DNS', at: 'a' },
      { start: 9, end: 14, text: 'wrong', at: 'b' },
    ];
    expect(keepValid(list, text).map((x) => x.text)).toEqual(['DNS']);
    expect(removeHighlight(list, 0).map((x) => x.start)).toEqual([9]);
  });
});

describe('command palette search', () => {
  const items: PaletteItem[] = [
    { id: 'a', title: 'Event loop and async execution', href: '/a', group: 'Lesson', keywords: 'promises microtasks' },
    { id: 'b', title: 'Redis caching strategies', href: '/b', group: 'Lesson', keywords: 'cache stampede' },
    { id: 'c', title: 'Scenario: cache stampede after a price change', href: '/c', group: 'Scenario', keywords: 'redis' },
    { id: 'd', title: 'Dashboard', href: '/', group: 'Page', keywords: 'home' },
  ];

  it('requires every term and ranks title matches first', () => {
    // c has the term in its title, so it outranks b, which only has it in its keywords.
    expect(searchPalette(items, 'cache').map((i) => i.id)).toEqual(['c', 'b']);
    expect(searchPalette(items, 'event async').map((i) => i.id)).toEqual(['a']);
    expect(searchPalette(items, 'nothing here')).toEqual([]);
  });

  it('returns the first items for an empty query and honours the limit', () => {
    expect(searchPalette(items, '  ', 2).map((i) => i.id)).toEqual(['a', 'b']);
  });

  it('matches group and keywords too', () => {
    expect(searchPalette(items, 'microtasks').map((i) => i.id)).toEqual(['a']);
    expect(searchPalette(items, 'page').map((i) => i.id)).toEqual(['d']);
  });
});

describe('filters', () => {
  const lessons = content;

  it('filters lessons by module, difficulty, status and text together', () => {
    const all = filterLessons(lessons, { module: '', difficulty: '', status: '', query: '' });
    expect(all).toHaveLength(lessons.length);
    const one = filterLessons(lessons, { module: 'databases', difficulty: '', status: '', query: '' });
    expect(one.every((l) => l.module === 'databases')).toBe(true);
    expect(filterLessons(lessons, { module: '', difficulty: 'nope', status: '', query: '' })).toEqual([]);
    const byText = filterLessons(lessons, { module: '', difficulty: '', status: '', query: 'event loop' });
    expect(byText.length).toBeGreaterThan(0);
    expect(byText.every((l) => matchesAllTerms(`${l.title} ${l.summary} ${l.moduleTitle} ${l.tags.join(' ')}`, 'event loop'))).toBe(true);
  });

  it('filters scenarios by module and difficulty', () => {
    const scenarios = [
      { module: 'databases', difficulty: 'advanced', title: 'Index bloat', scale_assumptions: 'big' },
      { module: 'databases', difficulty: 'beginner', title: 'Slow query', scale_assumptions: 'small' },
      { module: 'realtime', difficulty: 'advanced', title: 'Fan out', scale_assumptions: 'many' },
    ];
    expect(filterScenarios(scenarios, { module: 'databases', difficulty: 'advanced', query: '' }).map((s) => s.title)).toEqual(['Index bloat']);
    expect(filterScenarios(scenarios, { module: '', difficulty: '', query: 'FAN' }).map((s) => s.title)).toEqual(['Fan out']);
  });
});

describe('lab calculators', () => {
  it('applies Little’s law and sizes a pool with headroom', () => {
    expect(littlesLaw(200, 0.05)).toBe(10);
    expect(poolSize(200, 0.05, 1.5)).toBe(15);
    expect(() => littlesLaw(-1, 1)).toThrow(RangeError);
  });

  it('gives Amdahl speedup, limited by the serial part', () => {
    expect(amdahlSpeedup(0.9, 1)).toBeCloseTo(1, 10);
    expect(amdahlSpeedup(0.9, 10)).toBeCloseTo(5.263, 3);
    expect(amdahlSpeedup(1, 1000)).toBeCloseTo(1000, 6);
    expect(() => amdahlSpeedup(1.2, 2)).toThrow(RangeError);
    expect(() => amdahlSpeedup(0.5, 0)).toThrow(RangeError);
  });

  it('converts an availability target into downtime', () => {
    const nines = downtimeBudget(99.9);
    expect(nines.perYearMinutes).toBeCloseTo(525.96, 1);
    expect(nines.perMonthMinutes).toBeCloseTo(43.83, 1);
    expect(() => downtimeBudget(100)).toThrow(RangeError);
  });

  it('caps the full-jitter backoff window', () => {
    expect(backoffWindow(100, 5000, 0)).toEqual({ ceilingMs: 100, meanMs: 50 });
    expect(backoffWindow(100, 5000, 3)).toEqual({ ceilingMs: 800, meanMs: 400 });
    expect(backoffWindow(100, 5000, 10).ceilingMs).toBe(5000);
  });

  it('converts a daily volume into average and peak rates', () => {
    const r = dailyToPeakPerSecond(864_000, 3);
    expect(r.average).toBeCloseTo(10, 10);
    expect(r.peak).toBeCloseTo(30, 10);
  });
});

describe('order saga simulation', () => {
  it('completes every step when nothing fails', async () => {
    const out = await simulateOrderSaga({ failAt: null, compensationFails: false });
    expect(out.result).toEqual({ status: 'completed' });
    expect(Object.values(out.statuses)).toEqual(['done', 'done', 'done']);
  });

  it('undoes the finished steps in reverse order when a later step fails', async () => {
    const out = await simulateOrderSaga({ failAt: 'Create shipment', compensationFails: false });
    expect(out.result).toMatchObject({ status: 'compensated', failedStep: 'Create shipment' });
    expect(out.log).toEqual(['do: Reserve stock', 'do: Charge payment', 'fail: Create shipment', 'undo: Charge payment', 'undo: Reserve stock']);
    expect(out.statuses).toEqual({ 'Reserve stock': 'compensated', 'Charge payment': 'compensated', 'Create shipment': 'failed' });
  });

  it('stops for a person when an undo fails', async () => {
    const out = await simulateOrderSaga({ failAt: 'Create shipment', compensationFails: true });
    expect(out.result).toMatchObject({ status: 'needs-intervention', compensationFailedAt: 'Charge payment' });
    expect(out.statuses['Charge payment']).toBe('stuck');
    expect(out.statuses['Reserve stock']).toBe('done');
  });

  it('derives statuses from a log', () => {
    expect(statusesFrom([])).toEqual({ 'Reserve stock': 'pending', 'Charge payment': 'pending', 'Create shipment': 'pending' });
  });
});
