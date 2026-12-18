import { loadContent } from '@/lib/content';
import { HighlightsList, type LessonRef } from '@/components/HighlightsList';

export const metadata = { title: 'Highlights' };

export default function Highlights() {
  const { lessons } = loadContent();
  const refs: LessonRef[] = lessons.map((l) => ({ id: l.id, title: l.title, href: `/learn/${l.module}/${l.slug}` }));
  return (
    <div className="page">
      <p className="eyebrow">Your passages</p>
      <h1>Highlights</h1>
      <p className="lead">Every passage you highlighted, grouped by lesson. Highlights are kept in this browser.</p>
      <HighlightsList lessons={refs} />
    </div>
  );
}
