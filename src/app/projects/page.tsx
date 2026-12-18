import Link from 'next/link';
import { loadContent } from '@/lib/content';

export const metadata = { title: 'Projects' };

export default function Projects() {
  const { projects } = loadContent();
  return (
    <div className="page">
      <p className="eyebrow">Case studies and build projects</p>
      <h1>Projects</h1>
      <p className="lead">
        Each project combines lessons into one system you can build, test and explain.
        {' '}{projects.length} written so far.
      </p>
      <div className="list">
        {projects.map((p) => (
          <div className="list-item" key={p.id}>
            <div>
              <Link className="title" href={`/projects/${p.id}`}>{p.title}</Link>
              <div className="meta">{p.summary}</div>
            </div>
            <span className="badge">{p.difficulty}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
