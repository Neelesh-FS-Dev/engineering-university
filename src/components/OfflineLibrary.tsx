'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getLesson, listLessons, removeLesson, type OfflineLesson } from '@/lib/offline-store';

/** Lists the lessons saved on this device and reads one of them without a network. */
export function OfflineLibrary() {
  const [lessons, setLessons] = useState<OfflineLesson[] | null>(null);
  const [reading, setReading] = useState<OfflineLesson | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    listLessons().then(setLessons).catch(() => {
      setError('This browser cannot open the offline library.');
      setLessons([]);
    });
  }, []);

  async function read(id: string) {
    const found = await getLesson(id).catch(() => undefined);
    setReading(found ?? null);
  }

  async function remove(id: string) {
    await removeLesson(id);
    setLessons((all) => (all ?? []).filter((l) => l.id !== id));
    setReading((r) => (r?.id === id ? null : r));
  }

  if (lessons === null) return <p className="meta">Loading the offline library…</p>;
  if (error) return <p role="alert">{error}</p>;
  if (lessons.length === 0) {
    return <p>No lessons saved on this device yet. Open a lesson while you are online and it will be saved here.</p>;
  }

  return (
    <div>
      <p className="meta">{lessons.length} lesson{lessons.length === 1 ? '' : 's'} saved on this device.</p>
      <div className="list">
        {lessons.map((l) => (
          <div className="list-item" key={l.id}>
            <div>
              <span className="title">{l.title}</span>
              <div className="meta">{l.moduleTitle} · saved {new Date(l.savedAt).toLocaleDateString('en-GB')}</div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'start' }}>
              <button type="button" className="btn" onClick={() => read(l.id)} aria-label={`Read ${l.title} offline`}>Read</button>
              <button type="button" className="btn" onClick={() => remove(l.id)} aria-label={`Remove ${l.title} from this device`}>Remove</button>
            </div>
          </div>
        ))}
      </div>
      {reading && (
        <article aria-labelledby="offline-reading" style={{ marginTop: 28 }}>
          <h2 id="offline-reading" style={{ fontSize: '1.3rem', fontWeight: 600 }}>{reading.title}</h2>
          <p className="meta"><Link href={reading.href}>Open the online version with the quiz and tutor</Link></p>
          <div className="prose" dangerouslySetInnerHTML={{ __html: reading.html }} />
        </article>
      )}
    </div>
  );
}
