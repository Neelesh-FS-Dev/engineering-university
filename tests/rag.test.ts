import { describe, expect, it } from 'vitest';
import { buildIndex, chunkText, cosine, embed, topK } from '@/lib/rag';

const words = (n: number, prefix = 'w') => Array.from({ length: n }, (_, i) => `${prefix}${i}`).join(' ');

describe('chunkText', () => {
  it('splits into windows of the given size with overlap', () => {
    const chunks = chunkText(words(10), { size: 4, overlap: 1 });
    expect(chunks[0]!.split(' ')).toEqual(['w0', 'w1', 'w2', 'w3']);
    expect(chunks[1]!.split(' ')[0]).toBe('w3'); // one word repeated from the previous chunk
    expect(chunks.at(-1)!.split(' ').at(-1)).toBe('w9'); // nothing is lost at the end
  });

  it('returns one chunk for short text', () => {
    expect(chunkText('just a few words', { size: 100, overlap: 10 })).toEqual(['just a few words']);
  });

  it('rejects an overlap that is not smaller than the size', () => {
    expect(() => chunkText('a b c', { size: 3, overlap: 3 })).toThrow(RangeError);
  });
});

describe('embed and cosine', () => {
  it('scores identical text at 1 and unrelated text near 0', () => {
    const a = embed('refund policy for cancelled orders');
    expect(cosine(a, embed('refund policy for cancelled orders'))).toBeCloseTo(1, 5);
    expect(cosine(a, embed('quantum chromodynamics lattice'))).toBeLessThan(0.1);
  });

  it('returns zero for empty text rather than NaN', () => {
    expect(cosine(embed(''), embed('hello'))).toBe(0);
  });
});

describe('retrieval', () => {
  const docs = [
    { id: 'shipping', text: 'Orders ship within two business days. Shipping is free above fifty dollars.' },
    { id: 'refunds', text: 'Refunds are issued to the original payment method within seven days of cancellation.' },
    { id: 'security', text: 'Passwords are hashed with scrypt and sessions expire after thirty minutes.' },
  ];

  it('ranks the chunk that shares the query words first', () => {
    const index = buildIndex(docs, { size: 50, overlap: 5 });
    const [best] = topK('how long do refunds take after cancellation', index, 3);
    expect(best!.id.startsWith('refunds')).toBe(true);
  });

  it('returns k results ordered by score', () => {
    const index = buildIndex(docs, { size: 50, overlap: 5 });
    const results = topK('shipping time', index, 2);
    expect(results).toHaveLength(2);
    expect(results[0]!.score).toBeGreaterThanOrEqual(results[1]!.score);
  });
});
