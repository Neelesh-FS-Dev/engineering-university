import Link from 'next/link';
import { loadContent } from '@/lib/content';

export const metadata = { title: 'Interview questions' };

const LEVELS = ['beginner', 'intermediate', 'advanced', 'senior'] as const;

export default function Interview() {
  const { lessons } = loadContent();
  const items = lessons.flatMap((l) =>
    l.interview.map((q) => ({ ...q, lessonTitle: l.title, href: `/learn/${l.module}/${l.slug}` })),
  );

  return (
    <div className="page">
      <p className="eyebrow">Interview preparation</p>
      <h1>Interview questions</h1>
      <p className="lead">
        Every question has a worked answer and the source of its “asked at” signal. Only questions marked
        {' '}<span className="badge">official</span> or <span className="badge">company-reported</span> come from sources that name companies.
      </p>
      {LEVELS.map((level) => {
        const group = items.filter((i) => i.level === level);
        if (group.length === 0) return null;
        return (
          <section key={level} style={{ marginBottom: 32 }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 600, textTransform: 'capitalize' }}>{level} ({group.length})</h2>
            {group.map((q, i) => (
              <details className="interview-item" key={`${level}-${i}`}>
                <summary>{q.question}</summary>
                <div className="answer">
                  <p>{q.answer}</p>
                  {q.follow_ups.length > 0 && (
                    <>
                      <p className="meta" style={{ fontWeight: 550 }}>Follow-up questions</p>
                      <ul>{q.follow_ups.map((f) => <li key={f}>{f}</li>)}</ul>
                    </>
                  )}
                  <p className="meta">
                    <span className="badge">{q.signal_source}</span>
                    From <Link href={q.href}>{q.lessonTitle}</Link>
                  </p>
                </div>
              </details>
            ))}
          </section>
        );
      })}
      {items.length === 0 && <p className="meta">No interview questions are published yet.</p>}
    </div>
  );
}
