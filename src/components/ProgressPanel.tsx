'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { KEYS, readJson } from '@/lib/storage';

type Last = { id: string; href: string; title: string; at: string } | null;

/** Client-only learner state on the dashboard. Reads localStorage after mount, so SSR shows zeros. */
export function ProgressPanel({ totalLessons }: { totalLessons: number }) {
  const [completed, setCompleted] = useState<string[]>([]);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [last, setLast] = useState<Last>(null);

  useEffect(() => {
    const load = () => {
      setCompleted(readJson<string[]>(KEYS.completed, []));
      setBookmarks(readJson<string[]>(KEYS.bookmarks, []));
      setLast(readJson<Last>(KEYS.lastOpened, null));
    };
    load();
    window.addEventListener('eu-storage', load);
    return () => window.removeEventListener('eu-storage', load);
  }, []);

  const pct = totalLessons ? Math.round((completed.length / totalLessons) * 100) : 0;

  return (
    <section aria-label="Your progress">
      <div className="progress-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}
        aria-label="Lessons completed">
        <span style={{ width: `${pct}%` }} />
      </div>
      <p className="meta" style={{ marginTop: 8, color: 'var(--muted)', fontSize: '0.92rem' }}>
        {completed.length} of {totalLessons} lessons complete · {bookmarks.length} bookmarked
      </p>
      {last && (
        <p style={{ marginTop: 12 }}>
          Continue learning: <Link href={last.href}>{last.title}</Link>
        </p>
      )}
    </section>
  );
}
