import { loadContent } from '@/lib/content';

export const dynamic = 'force-static';
import type { PaletteItem } from '@/lib/palette';

/** Pages and content for the command palette. Generated at build time, so it needs no server. */
const PAGE_ROWS: [string, string, string][] = [
  ['Dashboard', '/', 'Home progress'],
  ['30-day roadmap', '/roadmap', 'plan days schedule'],
  ['All modules', '/modules', 'curriculum topics'],
  ['Scenarios', '/scenarios', 'real world problems'],
  ['Projects', '/projects', 'case studies build'],
  ['Interview questions', '/interview', 'interview preparation'],
  ['Search lessons', '/search', 'find filter'],
  ['Review flashcards', '/review', 'spaced repetition revision due cards'],
  ['Highlights', '/highlights', 'highlighted passages notes'],
  ['Labs', '/labs', 'calculators simulation little law amdahl saga'],
  ['Offline library', '/offline', 'offline reading saved lessons'],
];
const PAGES: PaletteItem[] = PAGE_ROWS.map(([title, href, keywords]) => ({ id: `page:${href}`, title, href, group: 'Page', keywords }));

export function GET() {
  const { lessons, scenarios, projects } = loadContent();
  const items: PaletteItem[] = [
    ...PAGES,
    ...lessons.map((l) => ({
      id: `lesson:${l.id}`,
      title: l.title,
      href: `/learn/${l.module}/${l.slug}`,
      group: `Lesson · ${l.moduleTitle}`,
      keywords: [...l.tags, l.difficulty].join(' '),
    })),
    ...scenarios.map((s) => ({
      id: `scenario:${s.id}`,
      title: s.title,
      href: `/scenarios/${s.id}`,
      group: 'Scenario',
      keywords: `${s.module} ${s.difficulty}`,
    })),
    ...projects.map((p) => ({
      id: `project:${p.id}`,
      title: p.title,
      href: `/projects/${p.id}`,
      group: 'Project',
      keywords: p.modules.join(' '),
    })),
  ];
  return Response.json(items);
}
