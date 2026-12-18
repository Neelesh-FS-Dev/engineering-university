import Link from 'next/link';
import { loadContent } from '@/lib/content';

export const metadata = { title: '30-day roadmap' };

export default function Roadmap() {
  const { lessons, manifest } = loadContent();
  const days = Array.from({ length: 30 }, (_, i) => i + 1);

  return (
    <div className="page">
      <p className="eyebrow">First learning cycle</p>
      <h1>30-day roadmap</h1>
      <p className="lead">Each day lists its modules. A module shows “Not written yet” until its lessons are published.</p>
      <div className="list">
        {days.map((d) => {
          const mods = manifest.modules.filter((m) => m.days.includes(d));
          return (
            <div className="list-item" key={d} style={{ alignItems: 'flex-start' }}>
              <div style={{ minWidth: 72, fontWeight: 600 }}>Day {d}</div>
              <div style={{ flex: 1 }}>
                {mods.length === 0 && <span className="meta">No module mapped</span>}
                {mods.map((m) => {
                  const ls = lessons.filter((l) => l.module === m.slug);
                  return (
                    <div key={m.slug} style={{ marginBottom: 6 }}>
                      <span className="title">{m.title}</span>
                      <div className="meta">
                        {ls.length === 0 ? 'Not written yet' : ls.map((l, i) => (
                          <span key={l.id}>
                            {i > 0 && ' · '}
                            <Link href={`/learn/${l.module}/${l.slug}`}>{l.title}</Link>
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
