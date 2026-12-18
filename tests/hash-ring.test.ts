import { describe, expect, it } from 'vitest';
import { createHashRing } from '@/lib/hash-ring';

const keys = Array.from({ length: 20_000 }, (_, i) => `user:${i}`);

describe('consistent hash ring', () => {
  it('maps the same key to the same node every time', () => {
    const ring = createHashRing(['a', 'b', 'c']);
    expect(ring.nodeFor('user:42')).toBe(ring.nodeFor('user:42'));
  });

  it('spreads keys roughly evenly across nodes with virtual nodes', () => {
    const ring = createHashRing(['a', 'b', 'c', 'd'], 150);
    const counts: Record<string, number> = {};
    for (const k of keys) counts[ring.nodeFor(k)] = (counts[ring.nodeFor(k)] ?? 0) + 1;
    for (const n of ['a', 'b', 'c', 'd']) {
      expect(counts[n]! / keys.length).toBeGreaterThan(0.18);
      expect(counts[n]! / keys.length).toBeLessThan(0.32);
    }
  });

  it('moves only about 1/(N+1) of keys when a node is added', () => {
    const ring = createHashRing(['a', 'b', 'c', 'd']);
    const before = keys.map((k) => ring.nodeFor(k));
    ring.add('e');
    const moved = keys.filter((k, i) => ring.nodeFor(k) !== before[i]).length / keys.length;
    expect(moved).toBeGreaterThan(0.1);
    expect(moved).toBeLessThan(0.3); // ideal is 0.2 for 4 -> 5 nodes
  });

  it('only remaps the removed node’s keys when a node is removed', () => {
    const ring = createHashRing(['a', 'b', 'c', 'd']);
    const before = keys.map((k) => ring.nodeFor(k));
    ring.remove('c');
    keys.forEach((k, i) => {
      if (before[i] !== 'c') expect(ring.nodeFor(k)).toBe(before[i]);
      else expect(ring.nodeFor(k)).not.toBe('c');
    });
  });

  it('fails clearly on an empty ring', () => {
    expect(() => createHashRing([]).nodeFor('x')).toThrow('ring has no nodes');
  });
});
