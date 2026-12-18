'use client';

/**
 * Typed localStorage access. All learner state (progress, bookmarks, notes, history) lives here
 * until Supabase sync is enabled (phase 4). Access is guarded so SSR and privacy modes do not throw.
 */
export const KEYS = {
  completed: 'eu-completed', // string[] lesson ids
  bookmarks: 'eu-bookmarks', // string[] lesson ids
  notes: 'eu-notes', // Record<lessonId, string>
  lastOpened: 'eu-last-opened', // { id, href, at }
  theme: 'eu-theme',
  font: 'eu-font',
  highlights: 'eu-highlights', // Record<lessonId, Highlight[]>
  srs: 'eu-srs', // Record<cardId, CardState>
  syncMeta: 'eu-sync-meta', // Record<lessonId, ISO time of the last local change>
} as const;

export function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent('eu-storage', { detail: key }));
  } catch {
    // Storage full or disabled: the UI keeps working with in-memory state.
  }
}
