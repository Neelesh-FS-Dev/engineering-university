/**
 * Progress sync between this browser and the signed-in account. Pure functions only: the network
 * code is in sync-client.ts. Each lesson is merged as one unit by last writer wins, using the time
 * the lesson was last changed on each side.
 */
export type LocalState = { completed: boolean; bookmarked: boolean; note: string; updatedAt: string };

/** A row from public.learner_lesson_state, as the API returns it. */
export type RemoteRow = { lesson_id: string; completed: boolean; bookmarked: boolean; note: string; updated_at: string };

export const EPOCH = '1970-01-01T00:00:00.000Z';
/** Same limit as the database check constraint on learner_lesson_state.note. */
export const MAX_NOTE = 20000;

/**
 * Milliseconds for a timestamp. Postgres returns microseconds with an offset (2026-12-18T07:50:00.123456+00:00),
 * which Date.parse can reject, so the fraction is cut to milliseconds first.
 */
export function toMillis(ts: string): number {
  const m = ts.match(/^(.*T\d{2}:\d{2}:\d{2})(?:\.(\d+))?(.*)$/);
  if (!m) return Number.NaN;
  const [, head = '', fraction = '', tail = ''] = m;
  const ms = Date.parse(`${head}.${fraction.slice(0, 3).padEnd(3, '0')}${tail}`);
  return ms;
}

export function hasData(state: LocalState): boolean {
  return state.completed || state.bookmarked || state.note.length > 0;
}

export function merge(local: Record<string, LocalState>, remote: RemoteRow[]): {
  merged: Record<string, LocalState>;
  toPush: string[];
} {
  const merged: Record<string, LocalState> = { ...local };
  const toPush: string[] = [];
  const seen = new Set<string>();

  for (const row of remote) {
    seen.add(row.lesson_id);
    const theirs: LocalState = { completed: row.completed, bookmarked: row.bookmarked, note: row.note, updatedAt: row.updated_at };
    const mine = local[row.lesson_id];
    if (!mine) {
      merged[row.lesson_id] = theirs;
    } else if (toMillis(mine.updatedAt) > toMillis(theirs.updatedAt)) {
      toPush.push(row.lesson_id); // this browser changed the lesson after the server did
    } else {
      merged[row.lesson_id] = theirs; // the server is newer, or the two are equal: the server wins
    }
  }
  for (const [id, state] of Object.entries(local)) {
    if (!seen.has(id) && hasData(state)) toPush.push(id);
  }
  return { merged, toPush };
}

/** Local state keyed by lesson, built from the four stored values. */
export function localStates(input: {
  completed: string[];
  bookmarks: string[];
  notes: Record<string, string>;
  meta: Record<string, string>;
}): Record<string, LocalState> {
  const ids = new Set([...input.completed, ...input.bookmarks, ...Object.keys(input.notes), ...Object.keys(input.meta)]);
  const out: Record<string, LocalState> = {};
  for (const id of ids) {
    out[id] = {
      completed: input.completed.includes(id),
      bookmarked: input.bookmarks.includes(id),
      note: input.notes[id] ?? '',
      updatedAt: input.meta[id] ?? EPOCH,
    };
  }
  return out;
}

/** The four stored values for a set of merged states. Lessons with no data are left out. */
export function toStored(states: Record<string, LocalState>) {
  const kept = Object.entries(states).filter(([, s]) => hasData(s) || s.updatedAt !== EPOCH);
  return {
    completed: kept.filter(([, s]) => s.completed).map(([id]) => id),
    bookmarks: kept.filter(([, s]) => s.bookmarked).map(([id]) => id),
    notes: Object.fromEntries(kept.filter(([, s]) => s.note).map(([id, s]) => [id, s.note])),
    meta: Object.fromEntries(kept.map(([id, s]) => [id, s.updatedAt])),
  };
}

export function rowFor(userId: string, id: string, state: LocalState) {
  return {
    user_id: userId,
    lesson_id: id,
    completed: state.completed,
    bookmarked: state.bookmarked,
    note: state.note.slice(0, MAX_NOTE),
  };
}
