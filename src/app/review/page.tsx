import { loadContent } from '@/lib/content';
import { buildDeck } from '@/lib/flashcards';
import { ReviewSession } from '@/components/ReviewSession';

export const metadata = { title: 'Review flashcards' };

export default function Review() {
  const { lessons } = loadContent();
  const cards = buildDeck(lessons);
  return (
    <div className="page">
      <p className="eyebrow">Spaced repetition</p>
      <h1>Review</h1>
      <p className="lead">
        {cards.length} flashcards come from the quiz and interview questions in each lesson. Cards are
        scheduled with SM-2: the answers you find hard come back sooner. Progress stays in this browser.
      </p>
      <ReviewSession cards={cards} />
    </div>
  );
}
