import { describe, expect, it } from 'vitest';
import { createOfflineQueue, type Mutation, type QueueStorage } from '@/lib/offline-queue';

function memoryStorage(): QueueStorage & { raw: Mutation[] } {
  const store = { raw: [] as Mutation[] };
  return {
    get raw() { return store.raw; },
    load: () => structuredClone(store.raw),
    save: (items) => { store.raw = structuredClone(items); },
  };
}

function setup() {
  let clock = 1_000;
  let n = 0;
  const storage = memoryStorage();
  const queue = createOfflineQueue(storage, {
    baseDelayMs: 1_000,
    maxAttempts: 3,
    now: () => clock,
    newId: () => `m${++n}`,
  });
  return { queue, storage, advance: (ms: number) => (clock += ms) };
}

describe('offline queue', () => {
  it('sends queued mutations in order and removes them on success', async () => {
    const { queue, storage } = setup();
    queue.enqueue({ title: 'a' });
    queue.enqueue({ title: 'b' });
    const sentIds: string[] = [];
    const result = await queue.flush(async (m) => { sentIds.push(m.id); return 'ok'; });
    expect(sentIds).toEqual(['m1', 'm2']);
    expect(result).toEqual({ sent: 2, dropped: [] });
    expect(storage.raw).toEqual([]);
  });

  it('backs off after a retryable failure and does not resend before the delay', async () => {
    const { queue, advance } = setup();
    queue.enqueue({ title: 'a' });
    let calls = 0;
    await queue.flush(async () => { calls++; return 'retry'; });
    expect(calls).toBe(1);
    await queue.flush(async () => { calls++; return 'ok'; }); // still inside the backoff window
    expect(calls).toBe(1);
    advance(2_000 + 1); // attempts=1 gives a 2 s delay
    await queue.flush(async () => { calls++; return 'ok'; });
    expect(calls).toBe(2);
    expect(queue.pending()).toBe(0);
  });

  it('drops a mutation after maxAttempts and reports it', async () => {
    const { queue, advance } = setup();
    const item = queue.enqueue({ title: 'a' });
    const dropped: string[] = [];
    for (let i = 0; i < 3; i++) {
      advance(10 * 60_000); // skip past any backoff
      const r = await queue.flush(async () => 'retry');
      dropped.push(...r.dropped);
    }
    expect(dropped).toEqual([item.id]);
    expect(queue.pending()).toBe(0);
  });

  it('drops immediately on a permanent rejection', async () => {
    const { queue } = setup();
    const item = queue.enqueue({ title: 'bad' });
    const r = await queue.flush(async () => 'drop');
    expect(r.dropped).toEqual([item.id]);
  });

  it('treats a thrown error as retryable', async () => {
    const { queue, storage } = setup();
    queue.enqueue({ title: 'a' });
    await queue.flush(async () => { throw new Error('offline'); });
    expect(storage.raw).toHaveLength(1);
    expect(storage.raw[0]?.attempts).toBe(1);
  });
});
