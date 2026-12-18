/**
 * Bounded per-room event log. Each event gets a sequence number. A reconnecting client sends the last
 * sequence it saw and gets the missing events, or a "gap" when they have already been evicted, which
 * tells the client to reload state instead of trusting a partial history.
 */
export type Entry<T> = { seq: number; payload: T };
export type Since<T> = { kind: 'ok'; entries: Entry<T>[] } | { kind: 'gap'; oldestAvailable: number };

export function createReplayBuffer<T>(capacity: number) {
  if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError('capacity must be a positive integer');
  const entries: Entry<T>[] = [];
  let nextSeq = 1;

  return {
    append(payload: T): number {
      const seq = nextSeq++;
      entries.push({ seq, payload });
      if (entries.length > capacity) entries.shift();
      return seq;
    },
    latest: () => nextSeq - 1,
    since(lastSeq: number): Since<T> {
      const oldest = entries[0]?.seq ?? nextSeq;
      // Client is behind the buffer, or ahead of the server (the server restarted and lost its sequence).
      if (lastSeq + 1 < oldest || lastSeq >= nextSeq) return { kind: 'gap', oldestAvailable: oldest };
      return { kind: 'ok', entries: entries.filter((e) => e.seq > lastSeq) };
    },
  };
}
