'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { filterLessons, NO_FILTER, type LessonFilter } from '@/lib/filters';

export type SearchItem = {
  id: string;
  title: string;
  summary: string;
  tags: string[];
  module: string;
  moduleTitle: string;
  difficulty: string;
  status: string;
  href: string;
};

export type ModuleOption = { slug: string; title: string };

const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const;
const STATUSES = ['planned', 'drafted', 'reviewed', 'published'] as const;

/** Search and filter the lessons. Every filter is applied together; the text query matches all its terms. */
export function SearchBox({ items, modules }: { items: SearchItem[]; modules: ModuleOption[] }) {
  const [filter, setFilter] = useState<LessonFilter>(NO_FILTER);
  const results = useMemo(() => filterLessons(items, filter), [items, filter]);
  const active = filter.module || filter.difficulty || filter.status || filter.query.trim();
  const set = (patch: Partial<LessonFilter>) => setFilter((f) => ({ ...f, ...patch }));

  return (
    <div>
      <form role="search" aria-label="Search lessons" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="search" className="meta" style={{ display: 'block', marginBottom: 6 }}>Search lessons</label>
        <input id="search" className="search-input" type="search" value={filter.query} onChange={(e) => set({ query: e.target.value })}
          placeholder="For example: event loop, idempotency, DNS" autoComplete="off" />
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', marginBottom: 16 }}>
          <label className="meta" style={{ display: 'grid', gap: 4 }}>
            Module
            <select className="search-input" style={{ marginBottom: 0 }} value={filter.module} onChange={(e) => set({ module: e.target.value })}>
              <option value="">All modules</option>
              {modules.map((m) => <option key={m.slug} value={m.slug}>{m.title}</option>)}
            </select>
          </label>
          <label className="meta" style={{ display: 'grid', gap: 4 }}>
            Difficulty
            <select className="search-input" style={{ marginBottom: 0 }} value={filter.difficulty} onChange={(e) => set({ difficulty: e.target.value })}>
              <option value="">Any difficulty</option>
              {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="meta" style={{ display: 'grid', gap: 4 }}>
            Status
            <select className="search-input" style={{ marginBottom: 0 }} value={filter.status} onChange={(e) => set({ status: e.target.value })}>
              <option value="">Any status</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        </div>
      </form>

      <div className="meta" role="status" aria-live="polite" style={{ marginBottom: 8, display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <span>{results.length} of {items.length} lessons</span>
        {active && <button type="button" className="btn" onClick={() => setFilter(NO_FILTER)}>Clear filters</button>}
      </div>
      {active && results.length === 0 && <p className="meta">No lessons match these filters.</p>}
      <div className="list">
        {results.map((r) => (
          <div className="list-item" key={r.id}>
            <div>
              <Link className="title" href={r.href}>{r.title}</Link>
              <div className="meta">{r.moduleTitle} · {r.difficulty}</div>
              <div className="meta">{r.summary}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
