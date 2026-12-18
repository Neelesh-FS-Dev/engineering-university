'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Card } from '@/lib/flashcards';
import { GRADES, dayOf, isDue, newCard, review, type CardState } from '@/lib/sm2';
import { KEYS, readJson, writeJson } from '@/lib/storage';

/** New cards introduced in one session. Keeps a first visit from dumping the whole deck on the learner. */
export const NEW_PER_SESSION = 10;

type Srs = Record<string, CardState>;

/**
 * Flashcard review with SM-2 scheduling. Shows the cards due today first, then up to
 * NEW_PER_SESSION cards the learner has not seen. Each grade updates that card and saves it here.
 */
export function ReviewSession({ cards }: { cards: Card[] }) {
  const [today, setToday] = useState<string | null>(null);
  const [srs, setSrs] = useState<Srs>({});
  const [moduleFilter, setModuleFilter] = useState('');
  const [queue, setQueue] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState(0);

  useEffect(() => {
    setToday(dayOf(Date.now()));
    setSrs(readJson<Srs>(KEYS.srs, {}));
  }, []);

  const modules = useMemo(() => Array.from(new Map(cards.map((c) => [c.module, c.moduleTitle])).entries()), [cards]);
  const pool = useMemo(() => cards.filter((c) => !moduleFilter || c.module === moduleFilter), [cards, moduleFilter]);
  const dueCount = useMemo(() => (today ? pool.filter((c) => srs[c.id] && isDue(srs[c.id], today)).length : 0), [pool, srs, today]);
  const newCount = useMemo(() => pool.filter((c) => !srs[c.id]).length, [pool, srs]);
  const nextDue = useMemo(() => {
    const dates = pool.map((c) => srs[c.id]?.due).filter((d): d is string => !!d && (!today || d > today)).sort();
    return dates[0] ?? null;
  }, [pool, srs, today]);

  function startSession() {
    if (!today) return;
    const dueCards = pool.filter((c) => srs[c.id] && isDue(srs[c.id], today)).map((c) => c.id);
    const fresh = pool.filter((c) => !srs[c.id]).slice(0, NEW_PER_SESSION).map((c) => c.id);
    setQueue([...dueCards, ...fresh]);
    setIndex(0);
    setRevealed(false);
    setDone(0);
  }

  const currentId = queue?.[index];
  const current = currentId ? cards.find((c) => c.id === currentId) : undefined;

  function grade(quality: number) {
    if (!current || !today) return;
    const next = review(srs[current.id] ?? newCard(today), quality, today);
    const updated = { ...srs, [current.id]: next };
    setSrs(updated);
    writeJson(KEYS.srs, updated);
    setDone((d) => d + 1);
    setRevealed(false);
    setIndex((i) => i + 1);
  }

  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed && ['1', '2', '3', '4'].includes(e.key)) {
        grade(GRADES[Number(e.key) - 1]!.quality);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // grade reads the latest state through the closure of this render, so it re-binds each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  if (today === null) return <p className="meta">Loading your schedule…</p>;

  return (
    <div>
      <div className="list-item" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <div>
          <span className="title">{dueCount} due today</span>
          <div className="meta">{newCount} new · {cards.length - newCount} started in total{nextDue ? ` · next due ${nextDue}` : ''}</div>
        </div>
        <label className="meta" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          Module
          <select value={moduleFilter} onChange={(e) => { setModuleFilter(e.target.value); setQueue(null); }} className="search-input" style={{ width: 'auto', marginBottom: 0 }}>
            <option value="">All modules</option>
            {modules.map(([slug, title]) => <option key={slug} value={slug}>{title}</option>)}
          </select>
        </label>
      </div>

      {queue === null && (
        <p style={{ marginTop: 20 }}>
          <button type="button" className="btn" onClick={startSession} disabled={dueCount + Math.min(newCount, NEW_PER_SESSION) === 0}>
            {dueCount + Math.min(newCount, NEW_PER_SESSION) === 0 ? 'Nothing to review right now' : 'Start a review session'}
          </button>
        </p>
      )}

      {queue !== null && !current && (
        <section aria-live="polite" style={{ marginTop: 24 }}>
          <p className="title">Session complete: {done} card{done === 1 ? '' : 's'} reviewed.</p>
          <p className="meta">Cards you marked Again come back tomorrow. The rest are scheduled further out.</p>
          <button type="button" className="btn" onClick={() => setQueue(null)}>Done</button>
        </section>
      )}

      {current && (
        <article aria-live="polite" style={{ marginTop: 24, border: '1px solid var(--line)', borderRadius: 12, padding: 20, background: 'var(--surface)' }}>
          <p className="meta" style={{ marginTop: 0 }}>
            {index + 1} of {queue?.length} · {current.kind === 'quiz' ? 'Quiz question' : 'Interview question'} ·{' '}
            <Link href={current.href}>{current.lessonTitle}</Link>
          </p>
          <h2 style={{ fontSize: '1.15rem', fontWeight: 600, marginTop: 8 }}>{current.front}</h2>
          {!revealed ? (
            <button type="button" className="btn" onClick={() => setRevealed(true)} style={{ marginTop: 12 }}>
              Show answer <span className="meta" style={{ marginLeft: 6 }}>(Space)</span>
            </button>
          ) : (
            <>
              <p style={{ marginTop: 14, whiteSpace: 'pre-wrap' }}>{current.back}</p>
              <div role="group" aria-label="How well did you know it?" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
                {GRADES.map((g, i) => (
                  <button key={g.label} type="button" className="btn" title={g.hint} onClick={() => grade(g.quality)}>
                    {g.label} <span className="meta" style={{ marginLeft: 4 }}>({i + 1})</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </article>
      )}
    </div>
  );
}
