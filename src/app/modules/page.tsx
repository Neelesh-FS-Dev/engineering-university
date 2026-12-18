import Link from 'next/link';
import { loadContent } from '@/lib/content';

export const metadata = { title: 'All modules' };

export default function Modules() {
  const { lessons, manifest } = loadContent();
  return (
    <div className="page">
      <p className="eyebrow">Curriculum</p>
      <h1>All modules</h1>
      <p className="lead">{manifest.modules.length} modules. Topics come from the planning manifest; lessons are added as they are written.</p>
      <div className="list">
        {manifest.modules.map((m) => {
          const ls = lessons.filter((l) => l.module === m.slug);
          return (
            <div className="list-item" key={m.slug} style={{ flexDirection: 'column' }}>
              <div>
                <span className="meta">{m.id} · Day {m.days.join(', ')} · {m.status}</span>
                <div className="title">{m.title}</div>
              </div>
              <div className="meta">{m.topics.join(' · ')}</div>
              <div className="meta">
                {ls.length === 0 ? 'Not written yet' : ls.map((l) => (
                  <Link key={l.id} href={`/learn/${l.module}/${l.slug}`} style={{ marginRight: 12 }}>{l.title}</Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
