import { hash32 } from '@/lib/hash-ring';

/** Split text into word windows that overlap, so a sentence cut at a boundary still appears whole in one chunk. */
export function chunkText(text: string, opts: { size?: number; overlap?: number } = {}): string[] {
  const size = opts.size ?? 200;
  const overlap = opts.overlap ?? 40;
  if (size < 1 || overlap < 0 || overlap >= size) throw new RangeError('need size >= 1 and 0 <= overlap < size');
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  for (let start = 0; start < words.length; start += size - overlap) {
    chunks.push(words.slice(start, start + size).join(' '));
    if (start + size >= words.length) break;
  }
  return chunks;
}

/**
 * Deterministic stand-in for an embedding model: a hashed bag of words, L2-normalised.
 * It matches shared words only. A real embedding model maps meaning, so it also matches paraphrases.
 */
export function embed(text: string, dims = 512): Float32Array {
  const v = new Float32Array(dims);
  for (const w of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) v[hash32(w) % dims]! += 1;
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  if (norm > 0) for (let i = 0; i < v.length; i++) v[i]! /= norm;
  return v;
}

export function cosine(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) throw new RangeError('vectors must have the same length');
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i]! * b[i]!;
  return dot; // both vectors are normalised, so the dot product is the cosine
}

export type Indexed = { id: string; text: string; vec: Float32Array };

export function buildIndex(docs: { id: string; text: string }[], chunk = {}): Indexed[] {
  return docs.flatMap((d) =>
    chunkText(d.text, chunk).map((text, i) => ({ id: `${d.id}#${i}`, text, vec: embed(text) })),
  );
}

export function topK(query: string, index: Indexed[], k = 3): { id: string; text: string; score: number }[] {
  const q = embed(query);
  return index
    .map((c) => ({ id: c.id, text: c.text, score: cosine(q, c.vec) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
