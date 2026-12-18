/** One entry in the command palette: a page, a lesson, a scenario or a project. */
export type PaletteItem = { id: string; title: string; href: string; group: string; keywords: string };

/**
 * Every whitespace-separated term must appear somewhere in the item. Titles that start with the
 * first term rank highest, then titles that contain every term, then matches in the other fields.
 */
export function searchPalette(items: PaletteItem[], query: string, limit = 12): PaletteItem[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return items.slice(0, limit);

  const scored: { item: PaletteItem; score: number }[] = [];
  for (const item of items) {
    const title = item.title.toLowerCase();
    const haystack = `${title} ${item.group.toLowerCase()} ${item.keywords.toLowerCase()}`;
    if (!terms.every((t) => haystack.includes(t))) continue;
    let score = 1;
    if (title.startsWith(terms[0] ?? '')) score += 3;
    if (terms.every((t) => title.includes(t))) score += 2;
    scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
  return scored.slice(0, limit).map((s) => s.item);
}
