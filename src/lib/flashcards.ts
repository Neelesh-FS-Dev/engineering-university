import type { Lesson } from '@/lib/content';

/**
 * Flashcards come from the lesson's own quiz and interview questions, so they stay in step with the
 * content and need no separate authoring. A card's id is stable: it is the lesson id plus the index.
 */
export type Card = {
  id: string;
  lessonId: string;
  lessonTitle: string;
  module: string;
  moduleTitle: string;
  href: string;
  kind: 'quiz' | 'interview';
  front: string;
  back: string;
};

type DeckSource = Pick<Lesson, 'id' | 'title' | 'module' | 'moduleTitle' | 'slug' | 'quiz' | 'interview'>;

export function buildDeck(lessons: DeckSource[]): Card[] {
  return lessons.flatMap((lesson) => {
    const base = {
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      module: lesson.module,
      moduleTitle: lesson.moduleTitle,
      href: `/learn/${lesson.module}/${lesson.slug}`,
    };
    const quiz = lesson.quiz.map<Card>((q, i) => ({
      ...base,
      id: `${lesson.id}:q${i}`,
      kind: 'quiz',
      front: q.question,
      back: `${q.options[q.answer] ?? ''}. ${q.explanation}`,
    }));
    const interview = lesson.interview.map<Card>((q, i) => ({
      ...base,
      id: `${lesson.id}:i${i}`,
      kind: 'interview',
      front: q.question,
      back: q.answer,
    }));
    return [...quiz, ...interview];
  });
}
