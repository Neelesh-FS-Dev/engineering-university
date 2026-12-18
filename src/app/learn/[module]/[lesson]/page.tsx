import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { loadContent, neighbours } from '@/lib/content';
import { renderMarkdown } from '@/lib/markdown';
import { LessonTools } from '@/components/LessonTools';
import { Quiz } from '@/components/Quiz';
import { TutorPanel } from '@/components/TutorPanel';
import { Highlighter } from '@/components/Highlighter';
import { MermaidDiagrams } from '@/components/MermaidDiagrams';
import { OfflineSaver } from '@/components/OfflineSaver';

type Params = { module: string; lesson: string };

export function generateStaticParams() {
  return loadContent().lessons.map((l) => ({ module: l.module, lesson: l.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { module, lesson } = await params;
  const found = loadContent().lessons.find((l) => l.module === module && l.slug === lesson);
  return found ? { title: found.title, description: found.summary } : {};
}

export default async function LessonPage({ params }: { params: Promise<Params> }) {
  const { module, lesson: lessonSlug } = await params;
  const { lessons } = loadContent();
  const lesson = lessons.find((l) => l.module === module && l.slug === lessonSlug);
  if (!lesson) notFound();

  const { html, toc } = await renderMarkdown(lesson.body);
  const { prev, next } = neighbours(lessons, lesson.id);
  const byId = new Map(lessons.map((l) => [l.id, l]));
  const href = `/learn/${lesson.module}/${lesson.slug}`;

  return (
    <div className="reader">
      <article style={{ minWidth: 0 }}>
        <p className="eyebrow">{lesson.moduleTitle}{lesson.day ? ` · Day ${lesson.day}` : ''}</p>
        <h1>{lesson.title}</h1>
        <p className="lead">{lesson.summary}</p>
        <div style={{ marginBottom: 12 }}>
          <span className="badge">{lesson.difficulty}</span>
          <span className="badge">{lesson.readingMinutes} min read</span>
          <span className="badge">{lesson.status}</span>
        </div>

        {lesson.prerequisites.length > 0 && (
          <p className="meta" style={{ fontSize: '0.92rem' }}>
            Prerequisites:{' '}
            {lesson.prerequisites.map((id, i) => {
              const p = byId.get(id);
              return (
                <span key={id}>
                  {i > 0 && ', '}
                  {p ? <Link href={`/learn/${p.module}/${p.slug}`}>{p.title}</Link> : id}
                </span>
              );
            })}
          </p>
        )}

        <LessonTools lessonId={lesson.id} href={href} title={lesson.title} />

        <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
        <Highlighter lessonId={lesson.id} />
        <MermaidDiagrams />
        <OfflineSaver id={lesson.id} title={lesson.title} moduleTitle={lesson.moduleTitle} href={href} />

        <Quiz items={lesson.quiz} />

        <TutorPanel lessonId={lesson.id} />

        {lesson.references.length > 0 && (
          <section style={{ marginTop: 32 }} aria-labelledby="sources">
            <h2 id="sources" style={{ fontSize: '1.2rem', fontWeight: 600 }}>Sources</h2>
            <ul style={{ paddingLeft: '1.2em' }}>
              {lesson.references.map((r) => (
                <li key={r.url} style={{ marginBottom: 10 }}>
                  <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a>
                  <span className="meta" style={{ color: 'var(--muted)', fontSize: '0.88rem' }}>
                    {' '}— {r.source} · {r.type} · {r.difficulty}{r.language === 'hi' ? ' · Hindi' : ''}
                  </span>
                  <div style={{ fontSize: '0.92rem', color: 'var(--muted)' }}>{r.why}</div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <nav className="prev-next" aria-label="Lesson navigation">
          {prev ? (
            <Link href={`/learn/${prev.module}/${prev.slug}`}>← {prev.title}</Link>
          ) : <span />}
          {next ? (
            <Link href={`/learn/${next.module}/${next.slug}`} style={{ textAlign: 'right' }}>{next.title} →</Link>
          ) : <span />}
        </nav>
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
