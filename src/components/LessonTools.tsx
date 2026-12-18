'use client';

import { useEffect, useState } from 'react';
import { KEYS, readJson, writeJson } from '@/lib/storage';
import { touchLesson } from '@/lib/sync-client';

type Props = { lessonId: string; href: string; title: string };

/** Per-lesson learner state: completion, bookmark, notes, reading size, and "last opened". */
export function LessonTools({ lessonId, href, title }: Props) {
  const [done, setDone] = useState(false);
  const [saved, setSaved] = useState(false);
  const [notes, setNotes] = useState('');
  const [font, setFont] = useState(1);

  useEffect(() => {
    setDone(readJson<string[]>(KEYS.completed, []).includes(lessonId));
    setSaved(readJson<string[]>(KEYS.bookmarks, []).includes(lessonId));
    setNotes(readJson<Record<string, string>>(KEYS.notes, {})[lessonId] ?? '');
    setFont(readJson<number>(KEYS.font, 1));
    writeJson(KEYS.lastOpened, { id: lessonId, href, title, at: new Date().toISOString() });
  }, [lessonId, href, title]);

  function toggleList(key: string, setter: (v: boolean) => void, current: boolean) {
    const list = readJson<string[]>(key, []);
    const next = current ? list.filter((x) => x !== lessonId) : [...list, lessonId];
    writeJson(key, next);
    touchLesson(lessonId);
    setter(!current);
  }

  function saveNotes(value: string) {
    setNotes(value);
    const all = readJson<Record<string, string>>(KEYS.notes, {});
    if (value.trim()) all[lessonId] = value;
    else delete all[lessonId];
    writeJson(KEYS.notes, all);
    touchLesson(lessonId);
  }

  function setScale(next: number) {
    const clamped = Math.min(1.3, Math.max(0.85, Math.round(next * 100) / 100));
    setFont(clamped);
    writeJson(KEYS.font, clamped);
    document.documentElement.style.setProperty('--reader-scale', String(clamped));
  }

  return (
    <div>
      <div className="lesson-tools" role="group" aria-label="Lesson actions">
        <button type="button" className="btn" aria-pressed={done}
          onClick={() => toggleList(KEYS.completed, setDone, done)}>
          {done ? 'Completed' : 'Mark complete'}
        </button>
        <button type="button" className="btn" aria-pressed={saved}
          onClick={() => toggleList(KEYS.bookmarks, setSaved, saved)}>
          {saved ? 'Bookmarked' : 'Bookmark'}
        </button>
        <button type="button" className="btn" aria-label="A− smaller text" onClick={() => setScale(font - 0.05)}>A−</button>
        <button type="button" className="btn" aria-label="A+ larger text" onClick={() => setScale(font + 0.05)}>A+</button>
      </div>
      <details className="notes" style={{ marginBottom: 24 }}>
        <summary style={{ cursor: 'pointer', color: 'var(--muted)', fontSize: '0.9rem' }}>
          Personal notes {notes ? '(saved on this device)' : ''}
        </summary>
        <label htmlFor={`notes-${lessonId}`} className="meta" style={{ display: 'block', margin: '8px 0 6px', fontSize: '0.85rem', color: 'var(--muted)' }}>
          Notes stay in this browser until cloud sync is enabled.
        </label>
        <textarea id={`notes-${lessonId}`} value={notes} onChange={(e) => saveNotes(e.target.value)} />
      </details>
    </div>
  );
}
