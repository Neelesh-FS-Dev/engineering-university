'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { filterScenarios, type ScenarioFilter } from '@/lib/filters';

export type ScenarioRow = { id: string; title: string; difficulty: string; module: string; scale_assumptions: string };

const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const;

export function ScenarioList({ scenarios, modules }: { scenarios: ScenarioRow[]; modules: { slug: string; title: string }[] }) {
  const [f, setF] = useState<ScenarioFilter>({ module: '', difficulty: '', query: '' });
  const rows = useMemo(() => filterScenarios(scenarios, f), [scenarios, f]);
  const set = (patch: Partial<ScenarioFilter>) => setF((x) => ({ ...x, ...patch }));
  const active = f.module || f.difficulty || f.query.trim();

  return (
    <div>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', marginBottom: 16 }}>
        <label className="meta" style={{ display: 'grid', gap: 4 }}>
          Search
          <input className="search-input" type="search" value={f.query} onChange={(e) => set({ query: e.target.value })} style={{ marginBottom: 0 }} />
        </label>
        <label className="meta" style={{ display: 'grid', gap: 4 }}>
          Module
          <select className="search-input" style={{ marginBottom: 0 }} value={f.module} onChange={(e) => set({ module: e.target.value })}>
            <option value="">All modules</option>
            {modules.map((m) => <option key={m.slug} value={m.slug}>{m.title}</option>)}
          </select>
        </label>
        <label className="meta" style={{ display: 'grid', gap: 4 }}>
          Difficulty
          <select className="search-input" style={{ marginBottom: 0 }} value={f.difficulty} onChange={(e) => set({ difficulty: e.target.value })}>
            <option value="">Any difficulty</option>
            {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
      </div>
      <div className="meta" role="status" aria-live="polite" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
        <span>{rows.length} of {scenarios.length} scenarios</span>
        {active && <button type="button" className="btn" onClick={() => setF({ module: '', difficulty: '', query: '' })}>Clear filters</button>}
      </div>
      <div className="list">
        {rows.map((s) => (
          <div className="list-item" key={s.id}>
            <div>
              <Link className="title" href={`/scenarios/${s.id}`}>{s.title}</Link>
              <div className="meta">{s.scale_assumptions}</div>
            </div>
            <span className="badge">{s.difficulty}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
