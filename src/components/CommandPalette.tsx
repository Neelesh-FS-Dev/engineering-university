'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { searchPalette, type PaletteItem } from '@/lib/palette';

/**
 * Jump to any page, lesson, scenario or project. Opens with Ctrl+K or Cmd+K, or from the sidebar
 * button. Built on the native dialog element, so focus is kept inside it and Escape closes it.
 */
export function CommandPalette() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const loadedRef = useRef(false);
  const [items, setItems] = useState<PaletteItem[] | null>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const router = useRouter();
  const results = useMemo(() => (items ? searchPalette(items, query) : []), [items, query]);
  const listId = 'palette-results';

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (dialogRef.current?.open) close();
        else open();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // open and close only use refs and state setters, so the listener needs to be bound once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function open() {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    setQuery('');
    setActive(0);
    dialog.showModal();
    inputRef.current?.focus();
    if (!loadedRef.current) {
      loadedRef.current = true;
      fetch('/search-index.json')
        .then((r) => (r.ok ? (r.json() as Promise<PaletteItem[]>) : []))
        .then(setItems)
        .catch(() => setItems([]));
    }
  }

  function close() {
    dialogRef.current?.close();
  }

  function go(item: PaletteItem) {
    close();
    router.push(item.href);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = results[active];
      if (chosen) go(chosen);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="btn palette-trigger"
        onClick={open}
        aria-keyshortcuts="Control+K Meta+K"
        style={{ width: '100%', justifyContent: 'space-between' }}
      >
        <span>Jump to…</span>
        <kbd style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>Ctrl K</kbd>
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby="palette-title"
        className="palette"
        onClick={(e) => {
          if (e.target === dialogRef.current) close();
        }}
        onClose={() => triggerRef.current?.focus()}
      >
        <div className="palette-body">
          <h2 id="palette-title" className="sr-only">Jump to a page, lesson, scenario or project</h2>
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
            className="search-input"
            placeholder="Type a lesson, scenario or page"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            autoComplete="off"
          />
          <ul id={listId} role="listbox" aria-label="Matches" className="palette-list">
            {results.map((item, i) => (
              <li
                key={item.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'palette-option active' : 'palette-option'}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(item)}
              >
                <span className="title">{item.title}</span>
                <span className="meta">{item.group}</span>
              </li>
            ))}
          </ul>
          {items === null && <p className="meta">Loading the index…</p>}
          {items !== null && results.length === 0 && <p className="meta">No matches for “{query}”.</p>}
        </div>
      </dialog>
    </>
  );
}
