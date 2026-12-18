'use client';

import { useEffect, useState } from 'react';
import { KEYS, readJson, writeJson } from '@/lib/storage';
import { addHighlight, keepValid, removeHighlight, MAX_HIGHLIGHT_CHARS, type Highlight } from '@/lib/highlights';
import { applyHighlights, plainText, selectionOffsets } from '@/lib/dom-highlight';

type Stored = Record<string, Highlight[]>;

const REASON: Record<string, string> = {
  overlap: 'That passage overlaps a highlight you already made.',
  'too-long': `Highlights are limited to ${MAX_HIGHLIGHT_CHARS} characters.`,
  empty: 'Select some text first.',
};

/**
 * Highlights in the lesson article. Selecting text shows a Highlight button. Highlights are stored
 * per lesson in this browser, re-applied on each visit, and listed below the article with a Remove
 * button, which is the keyboard and screen-reader route to the same change.
 */
export function Highlighter({ lessonId }: { lessonId: string }) {
  const [list, setList] = useState<Highlight[]>([]);
  const [pending, setPending] = useState<{ start: number; end: number; text: string; top: number; left: number } | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.prose');
    if (!root) return;
    const stored = readJson<Stored>(KEYS.highlights, {})[lessonId] ?? [];
    const valid = keepValid(stored, plainText(root));
    setList(valid);
    applyHighlights(root, valid);
    if (valid.length !== stored.length) save(valid);
  }, [lessonId]);

  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.prose');
    if (!root) return;
    const update = () => {
      const sel = selectionOffsets(root);
      if (!sel || sel.text.trim().length === 0) {
        setPending(null);
        return;
      }
      const rect = window.getSelection()?.getRangeAt(0).getBoundingClientRect();
      if (!rect || rect.bottom < 0 || rect.top > window.innerHeight) {
        setPending(null); // the selection is off-screen: a fixed button would be unreachable
        return;
      }
      const top = Math.min(Math.max(8, rect.top - 44), window.innerHeight - 52);
      setPending({ ...sel, top, left: rect.left + rect.width / 2 });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPending(null);
    };
    document.addEventListener('selectionchange', update);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('selectionchange', update);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  function save(next: Highlight[]) {
    const all = readJson<Stored>(KEYS.highlights, {});
    if (next.length) all[lessonId] = next;
    else delete all[lessonId];
    writeJson(KEYS.highlights, all);
  }

  function add() {
    if (!pending) return;
    const root = document.querySelector<HTMLElement>('.prose');
    if (!root) return;
    const result = addHighlight(list, { start: pending.start, end: pending.end, text: pending.text, at: new Date().toISOString() });
    if (!result.ok) {
      setNotice(REASON[result.reason] ?? 'The highlight could not be saved.');
      return;
    }
    setList(result.list);
    save(result.list);
    applyHighlights(root, result.list);
    setNotice('');
    setPending(null);
    window.getSelection()?.removeAllRanges();
  }

  function remove(start: number) {
    const root = document.querySelector<HTMLElement>('.prose');
    const next = removeHighlight(list, start);
    setList(next);
    save(next);
    if (root) applyHighlights(root, next);
  }

  return (
    <>
      {pending && (
        <button
          type="button"
          className="btn highlight-button"
          style={{ position: 'fixed', top: pending.top, left: pending.left, transform: 'translateX(-50%)', zIndex: 30 }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={add}
        >
          Highlight
        </button>
      )}
      <details className="highlights-panel" style={{ marginBottom: 24 }}>
        <summary style={{ cursor: 'pointer', color: 'var(--muted)', fontSize: '0.9rem' }}>
          Highlights in this lesson ({list.length})
        </summary>
        {list.length === 0 && (
          <p className="meta" style={{ color: 'var(--muted)', fontSize: '0.9rem', margin: '8px 0' }}>
            Select text in the lesson and choose Highlight. Highlights stay in this browser.
          </p>
        )}
        <ul style={{ paddingLeft: 0, listStyle: 'none', margin: '8px 0' }}>
          {list.map((h) => (
            <li key={h.start} style={{ display: 'flex', gap: 12, alignItems: 'baseline', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
              <span style={{ fontSize: '0.92rem' }}>“{h.text.length > 140 ? `${h.text.slice(0, 140)}…` : h.text}”</span>
              <button type="button" className="btn" onClick={() => remove(h.start)} aria-label={`Remove highlight: ${h.text.slice(0, 40)}`}>Remove</button>
            </li>
          ))}
        </ul>
        {notice && <p role="status" className="meta" style={{ color: 'var(--muted)' }}>{notice}</p>}
      </details>
    </>
  );
}
