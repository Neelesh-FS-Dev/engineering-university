import { notFound } from 'next/navigation';
import { loadContent } from '@/lib/content';
import { renderMarkdown } from '@/lib/markdown';

export function generateStaticParams() {
  return loadContent().projects.map((p) => ({ id: p.id }));
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = loadContent().projects.find((p) => p.id === id);
  if (!project) notFound();
  const { html, toc } = await renderMarkdown(project.body);
  return (
    <div className="reader">
      <article style={{ minWidth: 0 }}>
        <p className="eyebrow">Project {project.id}</p>
        <h1>{project.title}</h1>
        <p className="lead">{project.summary}</p>
        <div style={{ marginBottom: 12 }}>
          <span className="badge">{project.difficulty}</span>
          <span className="badge">{project.status}</span>
          {project.modules.map((m) => <span className="badge" key={m}>{m}</span>)}
        </div>
        <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
      </article>
      <aside className="toc" aria-label="On this page">
        <div className="eyebrow">On this page</div>
        {toc.map((t) => (
          <a key={t.id} href={`#${t.id}`} className={`depth-${t.depth}`}>{t.text}</a>
        ))}
      </aside>
    </div>
  );
}
