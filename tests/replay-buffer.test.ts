import { describe, expect, it } from 'vitest';
import { createReplayBuffer } from '@/lib/replay-buffer';
import { createRoomHub } from '@/lib/room-hub';

describe('replay buffer', () => {
  it('returns only events after the client’s last sequence', () => {
    const b = createReplayBuffer<string>(10);
    b.append('a'); b.append('b'); b.append('c');
    const r = b.since(1);
    expect(r).toEqual({ kind: 'ok', entries: [{ seq: 2, payload: 'b' }, { seq: 3, payload: 'c' }] });
  });

  it('reports a gap when the client is behind the eviction point', () => {
    const b = createReplayBuffer<number>(2);
    [1, 2, 3, 4].forEach((n) => b.append(n)); // keeps seq 3 and 4
    expect(b.since(1)).toEqual({ kind: 'gap', oldestAvailable: 3 });
    expect(b.since(2)).toEqual({ kind: 'ok', entries: [{ seq: 3, payload: 3 }, { seq: 4, payload: 4 }] });
  });

  it('reports a gap when the client is ahead of a restarted server', () => {
    const b = createReplayBuffer<number>(5);
    b.append(1);
    expect(b.since(99).kind).toBe('gap');
  });

  it('rejects an invalid capacity', () => {
    expect(() => createReplayBuffer(0)).toThrow(RangeError);
  });
});

describe('room hub', () => {
  it('fans out a published event to every member of the room only', () => {
    const hub = createRoomHub<string>({ capacity: 10 });
    const got: string[] = [];
    hub.join('r1', (_, p) => got.push(`a:${p}`));
    hub.join('r1', (_, p) => got.push(`b:${p}`));
    hub.join('r2', (_, p) => got.push(`other:${p}`));
    hub.publish('r1', 'hi');
    expect(got.sort()).toEqual(['a:hi', 'b:hi']);
  });

  it('replays missed events to a rejoining member and stops after leave', () => {
    const hub = createRoomHub<string>({ capacity: 10 });
    hub.publish('r', 'one');
    hub.publish('r', 'two');
    const live: string[] = [];
    const { missed, leave } = hub.join('r', (_, p) => live.push(p), 1);
    expect(missed).toEqual({ kind: 'ok', entries: [{ seq: 2, payload: 'two' }] });
    hub.publish('r', 'three');
    leave();
    hub.publish('r', 'four');
    expect(live).toEqual(['three']);
    expect(hub.memberCount('r')).toBe(0);
  });
});
