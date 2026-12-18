/** Filtering for the lesson and scenario lists. Pure, so the rules are tested without a browser. */

/** True when every whitespace-separated term appears in the text, ignoring case. */
export function matchesAllTerms(text: string, query: string): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hay = text.toLowerCase();
  return terms.every((t) => hay.includes(t));
}

export type LessonFilter = { module: string; difficulty: string; status: string; query: string };
export const NO_FILTER: LessonFilter = { module: '', difficulty: '', status: '', query: '' };

type FilterableLesson = {
  module: string;
  difficulty: string;
  status: string;
  title: string;
  summary: string;
  tags: string[];
  moduleTitle: string;
};

export function filterLessons<T extends FilterableLesson>(lessons: T[], f: LessonFilter): T[] {
  return lessons.filter(
    (l) =>
      (!f.module || l.module === f.module) &&
      (!f.difficulty || l.difficulty === f.difficulty) &&
      (!f.status || l.status === f.status) &&
      (!f.query.trim() || matchesAllTerms([l.title, l.summary, l.moduleTitle, ...l.tags].join(' '), f.query)),
  );
}

export type ScenarioFilter = { module: string; difficulty: string; query: string };

type FilterableScenario = { module: string; difficulty: string; title: string; scale_assumptions: string };

export function filterScenarios<T extends FilterableScenario>(scenarios: T[], f: ScenarioFilter): T[] {
  return scenarios.filter(
    (s) =>
      (!f.module || s.module === f.module) &&
      (!f.difficulty || s.difficulty === f.difficulty) &&
      (!f.query.trim() || matchesAllTerms(`${s.title} ${s.scale_assumptions}`, f.query)),
  );
}
