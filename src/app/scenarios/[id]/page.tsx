import { notFound } from 'next/navigation';
import { loadContent } from '@/lib/content';
import { renderMarkdown } from '@/lib/markdown';

export function generateStaticParams() {
  return loadContent().scenarios.map((s) => ({ id: s.id }));
}

export default async function ScenarioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const scenario = loadContent().scenarios.find((s) => s.id === id);
  if (!scenario) notFound();
  const { html, toc } = await renderMarkdown(scenario.body);
  return (
    <div className="reader">
      <article style={{ minWidth: 0 }}>
        <p className="eyebrow">Scenario {scenario.id}</p>
        <h1>{scenario.title}</h1>
        <p className="lead">{scenario.scale_assumptions}</p>
        <div style={{ marginBottom: 12 }}>
          <span className="badge">{scenario.difficulty}</span>
          <span className="badge">{scenario.status}</span>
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
