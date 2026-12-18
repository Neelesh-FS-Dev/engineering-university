import { loadContent } from '@/lib/content';
import { SearchBox, type ModuleOption, type SearchItem } from '@/components/SearchBox';

export const metadata = { title: 'Search' };

export default function Search() {
  const { lessons, manifest } = loadContent();
  const items: SearchItem[] = lessons.map((l) => ({
    id: l.id,
    title: l.title,
    summary: l.summary,
    tags: l.tags,
    module: l.module,
    moduleTitle: l.moduleTitle,
    difficulty: l.difficulty,
    status: l.status,
    href: `/learn/${l.module}/${l.slug}`,
  }));
  const modules: ModuleOption[] = manifest.modules
    .filter((m) => lessons.some((l) => l.module === m.slug))
    .map((m) => ({ slug: m.slug, title: m.title }));
  return (
    <div className="page">
      <h1>Search</h1>
      <p className="lead">Searches lesson titles, summaries, tags and module names. Filters narrow the results further.</p>
      <SearchBox items={items} modules={modules} />
    </div>
  );
}
