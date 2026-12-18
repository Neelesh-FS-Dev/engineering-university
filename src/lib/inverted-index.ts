/**
 * A small inverted index with BM25 ranking, written to show what a search engine such as Elasticsearch
 * does per query: an analyzer turns text into terms, postings map each term to the documents that
 * contain it, and a scorer combines term frequency, document frequency and document length.
 * The scoring follows Lucene's BM25 (the default similarity in Elasticsearch): k1 = 1.2 and b = 0.75 by default.
 */

const STOPWORDS = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'with', 'for', 'is', 'it', 'by']);

/** The analyzer: lowercase, split on anything that is not a letter or digit, drop stopwords. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0 && !STOPWORDS.has(t));
}

export type Doc = { id: string; text: string };

export type Index = {
  docCount: number;
  avgLength: number;
  lengths: Map<string, number>;
  /** term -> (docId -> term frequency). This is the posting list. */
  postings: Map<string, Map<string, number>>;
};

export function buildIndex(docs: Doc[]): Index {
  const postings = new Map<string, Map<string, number>>();
  const lengths = new Map<string, number>();
  for (const doc of docs) {
    const terms = tokenize(doc.text);
    lengths.set(doc.id, terms.length);
    for (const term of terms) {
      let list = postings.get(term);
      if (!list) postings.set(term, (list = new Map()));
      list.set(doc.id, (list.get(doc.id) ?? 0) + 1);
    }
  }
  const total = [...lengths.values()].reduce((a, b) => a + b, 0);
  return {
    docCount: docs.length,
    avgLength: docs.length ? total / docs.length : 0,
    lengths,
    postings,
  };
}

/** Lucene's BM25 idf. It is always positive, so a term that appears in every document still adds a little. */
export function idf(docCount: number, docFreq: number): number {
  return Math.log(1 + (docCount - docFreq + 0.5) / (docFreq + 0.5));
}

export type Hit = { id: string; score: number };

export function search(index: Index, query: string, opts: { k1?: number; b?: number; limit?: number } = {}): Hit[] {
  const k1 = opts.k1 ?? 1.2;
  const b = opts.b ?? 0.75;
  const scores = new Map<string, number>();

  // Each query term is looked up once, in the posting list: this is why an inverted index is fast.
  for (const term of new Set(tokenize(query))) {
    const list = index.postings.get(term);
    if (!list) continue;
    const weight = idf(index.docCount, list.size);
    for (const [docId, tf] of list) {
      const len = index.lengths.get(docId) ?? 0;
      const norm = k1 * (1 - b + (b * len) / (index.avgLength || 1));
      const part = (weight * tf * (k1 + 1)) / (tf + norm);
      scores.set(docId, (scores.get(docId) ?? 0) + part);
    }
  }

  return [...scores.entries()]
    .map(([id, score]) => ({ id, score }))
    .sort((a, b2) => b2.score - a.score || (a.id < b2.id ? -1 : 1))
    .slice(0, opts.limit ?? 10);
}
