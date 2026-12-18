import { describe, expect, it } from 'vitest';
import { EPOCH, MAX_NOTE, localStates, merge, rowFor, toMillis, toStored, type LocalState, type RemoteRow } from '@/lib/sync';

const at = (iso: string): LocalState => ({ completed: false, bookmarked: false, note: '', updatedAt: iso });
const row = (lesson_id: string, updated_at: string, extra: Partial<RemoteRow> = {}): RemoteRow => ({
  lesson_id, completed: false, bookmarked: false, note: '', updated_at, ...extra,
});

describe('toMillis', () => {
  it('reads ISO and Postgres timestamps as the same instant', () => {
    expect(toMillis('2026-12-18T07:50:00.123Z')).toBe(Date.UTC(2026, 11, 18, 7, 50, 0, 123));
    expect(toMillis('2026-12-18T07:50:00.123456+00:00')).toBe(Date.UTC(2026, 11, 18, 7, 50, 0, 123));
    expect(toMillis('2026-12-18T07:50:00+00:00')).toBe(Date.UTC(2026, 11, 18, 7, 50, 0, 0));
  });

  it('returns NaN for something that is not a timestamp', () => {
    expect(Number.isNaN(toMillis('yesterday'))).toBe(true);
  });
});

describe('merge', () => {
  it('takes the server state when the server is newer, even across timestamp formats', () => {
    const local = { L001: { ...at('2026-12-18T07:00:00.000Z'), completed: true } };
    const remote = [row('L001', '2026-12-18T08:00:00.500123+00:00', { bookmarked: true })];
    const { merged, toPush } = merge(local, remote);
    expect(merged.L001).toEqual({ completed: false, bookmarked: true, note: '', updatedAt: '2026-12-18T08:00:00.500123+00:00' });
    expect(toPush).toEqual([]);
  });

  it('keeps and pushes the local state when this browser changed the lesson later', () => {
    const local = { L001: { ...at('2026-12-18T09:00:00.000Z'), note: 'my note' } };
    const remote = [row('L001', '2026-12-18T08:00:00.000+00:00', { note: 'old' })];
    const { merged, toPush } = merge(local, remote);
    expect(merged.L001?.note).toBe('my note');
    expect(toPush).toEqual(['L001']);
  });

  it('lets the server win a tie', () => {
    const iso = '2026-12-18T08:00:00.000Z';
    const { merged, toPush } = merge({ L001: { ...at(iso), completed: true } }, [row('L001', iso, { completed: false })]);
    expect(merged.L001?.completed).toBe(false);
    expect(toPush).toEqual([]);
  });

  it('pushes local-only lessons that have data, and ignores empty ones', () => {
    const local = {
      L001: { ...at(EPOCH), completed: true },
      L002: at('2026-12-18T08:00:00.000Z'),
    };
    const { toPush, merged } = merge(local, []);
    expect(toPush).toEqual(['L001']);
    expect(merged.L002).toBeDefined();
  });

  it('brings in server-only lessons without touching the local ones', () => {
    const { merged, toPush } = merge({}, [row('L007', '2026-12-18T08:00:00.000+00:00', { completed: true })]);
    expect(merged.L007?.completed).toBe(true);
    expect(toPush).toEqual([]);
  });
});

describe('local storage shape', () => {
  it('rebuilds per-lesson state from the stored values and keeps the timestamps', () => {
    const states = localStates({
      completed: ['L001'],
      bookmarks: ['L002'],
      notes: { L001: 'a note' },
      meta: { L001: '2026-12-18T08:00:00.000Z', L003: '2026-12-18T09:00:00.000Z' },
    });
    expect(states.L001).toEqual({ completed: true, bookmarked: false, note: 'a note', updatedAt: '2026-12-18T08:00:00.000Z' });
    expect(states.L002?.updatedAt).toBe(EPOCH);
    expect(states.L003).toEqual({ completed: false, bookmarked: false, note: '', updatedAt: '2026-12-18T09:00:00.000Z' });
  });

  it('writes back only what the merged state contains', () => {
    const stored = toStored({
      L001: { completed: true, bookmarked: false, note: '', updatedAt: '2026-12-18T08:00:00.000Z' },
      L002: { completed: false, bookmarked: true, note: 'n', updatedAt: EPOCH },
      L003: { completed: false, bookmarked: false, note: '', updatedAt: EPOCH },
    });
    expect(stored.completed).toEqual(['L001']);
    expect(stored.bookmarks).toEqual(['L002']);
    expect(stored.notes).toEqual({ L002: 'n' });
    expect(Object.keys(stored.meta).sort()).toEqual(['L001', 'L002']);
  });
});

describe('rowFor', () => {
  it('truncates notes to the database limit and never sends a timestamp', () => {
    const row = rowFor('user-1', 'L001', { completed: true, bookmarked: false, note: 'x'.repeat(MAX_NOTE + 5), updatedAt: EPOCH });
    expect(row.note).toHaveLength(MAX_NOTE);
    expect(row).not.toHaveProperty('updated_at');
    expect(row.user_id).toBe('user-1');
  });
});
