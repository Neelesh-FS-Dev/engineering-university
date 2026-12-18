import { createHash } from 'node:crypto';

/**
 * Consistent hashing with virtual nodes. Each physical node owns many points on a 32-bit ring;
 * a key belongs to the first point clockwise from its hash. Adding or removing one node moves only
 * the keys that fall on that node's points, about 1/N of all keys.
 */
export function hash32(input: string): number {
  return createHash('md5').update(input).digest().readUInt32BE(0);
}

export function createHashRing(nodes: string[], vnodes = 100) {
  const members = new Set(nodes);
  let points: { h: number; node: string }[] = [];

  function rebuild() {
    points = [];
    for (const node of members) {
      for (let i = 0; i < vnodes; i++) points.push({ h: hash32(`${node}#${i}`), node });
    }
    points.sort((a, b) => a.h - b.h);
  }
  rebuild();

  return {
    add(node: string) { if (!members.has(node)) { members.add(node); rebuild(); } },
    remove(node: string) { if (members.delete(node)) rebuild(); },
    nodeFor(key: string): string {
      if (points.length === 0) throw new Error('ring has no nodes');
      const h = hash32(key);
      let lo = 0, hi = points.length; // first index with point.h >= h
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (points[mid]!.h < h) lo = mid + 1; else hi = mid;
      }
      return (points[lo === points.length ? 0 : lo] as { node: string }).node; // wrap around
    },
    get size() { return members.size; },
  };
}
