'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { KEYS, readJson } from '@/lib/storage';
import type { Highlight } from '@/lib/highlights';

export type LessonRef = { id: string; title: string; href: string };

/** Highlights from every lesson, read from this browser after the page loads. */
export function HighlightsList({ lessons }: { lessons: LessonRef[] }) {
  const [stored, setStored] = useState<Record<string, Highlight[]> | null>(null);

  useEffect(() => {
    const load = () => setStored(readJson<Record<string, Highlight[]>>(KEYS.highlights, {}));
    load();
    window.addEventListener('eu-storage', load);
    return () => window.removeEventListener('eu-storage', load);
  }, []);

  if (stored === null) return <p className="meta">Loading…</p>;
  const groups = lessons
    .map((l) => ({ lesson: l, items: stored[l.id] ?? [] }))
    .filter((g) => g.items.length > 0);

  if (groups.length === 0) {
    return <p>No highlights yet. Select a passage in any lesson and choose Highlight.</p>;
  }
  return (
    <div>
      {groups.map(({ lesson, items }) => (
        <section key={lesson.id} style={{ marginBottom: 28 }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600 }}>
            <Link href={lesson.href}>{lesson.title}</Link> <span className="meta">({items.length})</span>
          </h2>
          <ul style={{ paddingLeft: '1.2em' }}>
            {items.map((h) => (
              <li key={h.start} style={{ marginBottom: 8 }}>“{h.text}”</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
