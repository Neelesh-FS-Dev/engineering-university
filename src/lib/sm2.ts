/**
 * SM-2 spaced repetition (SuperMemo, 1987). Each card keeps an ease factor, an interval in days, a
 * count of successful reviews in a row, and the day it is next due. Days are UTC calendar days
 * written as YYYY-MM-DD, so scheduling does not depend on the learner's time zone or clock drift.
 */
export type CardState = { ease: number; interval: number; reps: number; due: string };

/** The four buttons the learner presses, mapped onto SM-2 quality scores. */
export const GRADES = [
  { label: 'Again', quality: 0, hint: 'I did not know it. Show it again tomorrow.' },
  { label: 'Hard', quality: 3, hint: 'I got it with real effort.' },
  { label: 'Good', quality: 4, hint: 'I got it after a moment.' },
  { label: 'Easy', quality: 5, hint: 'I knew it at once.' },
] as const;

export type Quality = 0 | 1 | 2 | 3 | 4 | 5;

export const MIN_EASE = 1.3;

export function dayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** A card the learner has never reviewed. It is due today. */
export function newCard(today: string): CardState {
  return { ease: 2.5, interval: 0, reps: 0, due: today };
}

/** Apply one review. Quality below 3 is a lapse: the card restarts at one day. */
export function review(state: CardState, quality: number, today: string): CardState {
  if (!Number.isInteger(quality) || quality < 0 || quality > 5) {
    throw new RangeError('quality must be an integer from 0 to 5');
  }
  let { ease, interval, reps } = state;
  if (quality < 3) {
    reps = 0;
    interval = 1;
  } else {
    reps += 1;
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = 6;
    else interval = Math.round(interval * ease);
  }
  ease = ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  ease = Math.max(MIN_EASE, Math.round(ease * 100) / 100);
  return { ease, interval, reps, due: addDays(today, interval) };
}

export function isDue(state: CardState | undefined, today: string): boolean {
  return !state || state.due <= today;
}
