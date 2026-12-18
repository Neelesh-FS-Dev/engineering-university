import { createReplayBuffer, type Since } from '@/lib/replay-buffer';

/** Rooms of connected members. Publishing stores the event for replay and fans it out to every member. */
export type Send<T> = (seq: number, payload: T) => void;

export function createRoomHub<T>(opts: { capacity: number }) {
  const rooms = new Map<string, { log: ReturnType<typeof createReplayBuffer<T>>; members: Set<Send<T>> }>();

  function room(name: string) {
    let r = rooms.get(name);
    if (!r) {
      r = { log: createReplayBuffer<T>(opts.capacity), members: new Set() };
      rooms.set(name, r);
    }
    return r;
  }

  return {
    /** Join a room. Returns the missed events since lastSeq, then receives live events. */
    join(name: string, send: Send<T>, lastSeq = 0): { leave: () => void; missed: Since<T> } {
      const r = room(name);
      const missed = r.log.since(lastSeq);
      r.members.add(send);
      return {
        missed,
        leave: () => {
          r.members.delete(send);
          if (r.members.size === 0 && r.log.latest() === 0) rooms.delete(name);
        },
      };
    },
    publish(name: string, payload: T): number {
      const r = room(name);
      const seq = r.log.append(payload);
      for (const send of r.members) send(seq, payload);
      return seq;
    },
    memberCount: (name: string) => rooms.get(name)?.members.size ?? 0,
  };
}
