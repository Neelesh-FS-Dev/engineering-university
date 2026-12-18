import type { SupabaseClient } from '@supabase/supabase-js';
import { KEYS, readJson, writeJson } from '@/lib/storage';
import { localStates, merge, rowFor, toStored, type RemoteRow } from '@/lib/sync';

/** Lesson changes are stamped here, so the merge knows when this browser last changed a lesson. */
export function touchLesson(lessonId: string, at = new Date().toISOString()) {
  const meta = readJson<Record<string, string>>(KEYS.syncMeta, {});
  meta[lessonId] = at;
  writeJson(KEYS.syncMeta, meta);
}

function readLocal() {
  return localStates({
    completed: readJson<string[]>(KEYS.completed, []),
    bookmarks: readJson<string[]>(KEYS.bookmarks, []),
    notes: readJson<Record<string, string>>(KEYS.notes, {}),
    meta: readJson<Record<string, string>>(KEYS.syncMeta, {}),
  });
}

function writeLocal(states: ReturnType<typeof readLocal>) {
  const stored = toStored(states);
  writeJson(KEYS.completed, stored.completed);
  writeJson(KEYS.bookmarks, stored.bookmarks);
  writeJson(KEYS.notes, stored.notes);
  writeJson(KEYS.syncMeta, stored.meta);
}

/**
 * Pull the account's rows, merge them with this browser, write the result back, and push the lessons
 * this browser has newer. RLS limits every query to the signed-in user's rows.
 */
export async function syncWithCloud(client: SupabaseClient, userId: string): Promise<{ pulled: number; pushed: number }> {
  const { data, error } = await client
    .from('learner_lesson_state')
    .select('lesson_id, completed, bookmarked, note, updated_at')
    .eq('user_id', userId);
  if (error) throw error;

  const remote = (data ?? []) as RemoteRow[];
  const { merged, toPush } = merge(readLocal(), remote);
  writeLocal(merged);

  if (toPush.length > 0) {
    const rows = toPush.map((id) => rowFor(userId, id, merged[id]!));
    const { error: upsertError } = await client
      .from('learner_lesson_state')
      .upsert(rows, { onConflict: 'user_id,lesson_id' });
    if (upsertError) throw upsertError;
  }
  return { pulled: remote.length, pushed: toPush.length };
}
