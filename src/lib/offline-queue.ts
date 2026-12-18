/**
 * Offline mutation queue for a mobile client. Mutations are stored locally, sent in order when the
 * network is back, and retried with exponential backoff. Each mutation carries an idempotency key,
 * so a retry after a lost response does not create a duplicate on the server.
 */
export type Mutation = {
  id: string; // idempotency key, sent to the server as a header
  payload: unknown;
  attempts: number;
  nextAttemptAt: number; // epoch milliseconds
};

export type SendResult = 'ok' | 'retry' | 'drop';

export interface QueueStorage {
  load(): Mutation[];
  save(items: Mutation[]): void;
}

export type QueueOptions = {
  baseDelayMs?: number;
  maxDelayMs?: number;
  maxAttempts?: number;
  now?: () => number;
  newId?: () => string;
};

export function createOfflineQueue(storage: QueueStorage, options: QueueOptions = {}) {
  const baseDelayMs = options.baseDelayMs ?? 1_000;
  const maxDelayMs = options.maxDelayMs ?? 5 * 60_000;
  const maxAttempts = options.maxAttempts ?? 8;
  const now = options.now ?? Date.now;
  const newId = options.newId ?? (() => crypto.randomUUID());

  const read = () => storage.load();
  const write = (items: Mutation[]) => storage.save(items);

  return {
    enqueue(payload: unknown): Mutation {
      const item: Mutation = { id: newId(), payload, attempts: 0, nextAttemptAt: now() };
      write([...read(), item]);
      return item;
    },

    pending(): number {
      return read().length;
    },

    /**
     * Send every due mutation in order. Returns the ids that were dropped after too many attempts
     * or a permanent rejection, so the UI can show them to the user.
     */
    async flush(send: (m: Mutation) => Promise<SendResult>): Promise<{ sent: number; dropped: string[] }> {
      let sent = 0;
      const dropped: string[] = [];
      let queue = read();

      for (const item of [...queue]) {
        if (item.nextAttemptAt > now()) continue; // not due yet: keep ordering for later items
        const result = await send(item).catch((): SendResult => 'retry');
        queue = read().filter((q) => q.id !== item.id);
        if (result === 'ok') {
          sent++;
        } else if (result === 'drop' || item.attempts + 1 >= maxAttempts) {
          dropped.push(item.id);
        } else {
          const attempts = item.attempts + 1;
          const delay = Math.min(maxDelayMs, baseDelayMs * 2 ** attempts);
          queue.push({ ...item, attempts, nextAttemptAt: now() + delay });
          queue.sort((a, b) => a.nextAttemptAt - b.nextAttemptAt);
        }
        write(queue);
      }
      return { sent, dropped };
    },
  };
}
