/**
 * Highlights are character ranges over the lesson's plain text (the text nodes of the rendered
 * article, without diagrams). A range is stored with the exact text it covered, so a highlight whose
 * text no longer matches after a content change is dropped instead of landing on the wrong words.
 */
export type Highlight = { start: number; end: number; text: string; at: string };

export const MAX_HIGHLIGHT_CHARS = 1000;

export type AddResult =
  | { ok: true; list: Highlight[] }
  | { ok: false; reason: 'empty' | 'too-long' | 'overlap'; list: Highlight[] };

const overlaps = (a: Pick<Highlight, 'start' | 'end'>, b: Pick<Highlight, 'start' | 'end'>) =>
  a.start < b.end && b.start < a.end;

export function addHighlight(list: Highlight[], next: Highlight): AddResult {
  if (next.end <= next.start) return { ok: false, reason: 'empty', list };
  if (next.end - next.start > MAX_HIGHLIGHT_CHARS) return { ok: false, reason: 'too-long', list };
  if (list.some((h) => overlaps(h, next))) return { ok: false, reason: 'overlap', list };
  return { ok: true, list: [...list, next].sort((a, b) => a.start - b.start) };
}

export function removeHighlight(list: Highlight[], start: number): Highlight[] {
  return list.filter((h) => h.start !== start);
}

/** Keep only the highlights whose stored text still matches the lesson text at that position. */
export function keepValid(list: Highlight[], plainText: string): Highlight[] {
  return list.filter((h) => plainText.slice(h.start, h.end) === h.text);
}
