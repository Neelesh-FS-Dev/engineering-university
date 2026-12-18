import net from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createRealtimeServer } from '@/lib/realtime-server';

type Srv = ReturnType<typeof createRealtimeServer>;
let srv: Srv | undefined;
afterEach(async () => { await srv?.close(); srv = undefined; });

function listening(s: Srv) {
  return new Promise<void>((resolve) => s.wss.on('listening', () => resolve()));
}

/** A client that collects every message in order. */
function connect(port: number, room: string, lastSeq = 0) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/?room=${room}&lastSeq=${lastSeq}`);
  const messages: any[] = [];
  ws.on('message', (d) => messages.push(JSON.parse(d.toString())));
  const opened = new Promise<void>((resolve, reject) => { ws.once('open', () => resolve()); ws.once('error', reject); });
  return { ws, messages, opened };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('realtime server', () => {
  it('broadcasts a published event to every client in the room', async () => {
    srv = createRealtimeServer({ port: 0, capacity: 10, heartbeatMs: 10_000 });
    await listening(srv);
    const a = connect(srv.port, 'r1');
    const b = connect(srv.port, 'r1');
    await Promise.all([a.opened, b.opened]);
    await wait(20);
    srv.publish('r1', { text: 'hello' });
    await wait(50);
    expect(a.messages).toEqual([{ seq: 1, payload: { text: 'hello' } }]);
    expect(b.messages).toEqual([{ seq: 1, payload: { text: 'hello' } }]);
    a.ws.close(); b.ws.close();
  });

  it('resumes after reconnect: missed events first, then live', async () => {
    srv = createRealtimeServer({ port: 0, capacity: 10, heartbeatMs: 10_000 });
    await listening(srv);
    srv.publish('r2', 'e1');
    srv.publish('r2', 'e2');
    srv.publish('r2', 'e3');
    const c = connect(srv.port, 'r2', 1); // saw seq 1 before the drop
    await c.opened;
    await wait(30);
    srv.publish('r2', 'e4');
    await wait(50);
    expect(c.messages.map((m) => m.seq)).toEqual([2, 3, 4]);
    c.ws.close();
  });

  it('tells a client to reload when its gap is older than the buffer', async () => {
    srv = createRealtimeServer({ port: 0, capacity: 2, heartbeatMs: 10_000 });
    await listening(srv);
    for (let i = 1; i <= 5; i++) srv.publish('r3', i);
    const c = connect(srv.port, 'r3', 1);
    await c.opened;
    await wait(50);
    expect(c.messages[0]).toEqual({ type: 'gap', oldestAvailable: 4 });
    c.ws.close();
  });

  it('removes a client from its room when it closes', async () => {
    srv = createRealtimeServer({ port: 0, capacity: 10, heartbeatMs: 10_000 });
    await listening(srv);
    const c = connect(srv.port, 'r4');
    await c.opened;
    expect(srv.memberCount('r4')).toBe(1);
    const closed = new Promise((r) => c.ws.once('close', r));
    c.ws.close();
    await closed;
    await wait(20);
    expect(srv.memberCount('r4')).toBe(0);
  });

  it('drops a client that never answers pings (heartbeat)', async () => {
    srv = createRealtimeServer({ port: 0, capacity: 10, heartbeatMs: 50 });
    await listening(srv);
    // Raw TCP client: completes the WebSocket handshake, then never replies to pings.
    const raw = net.connect(srv.port, '127.0.0.1');
    const closed = new Promise<void>((resolve) => raw.once('close', () => resolve()));
    raw.write(
      'GET /?room=h HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n',
    );
    await wait(30);
    expect(srv.memberCount('h')).toBe(1);
    await Promise.race([closed, wait(1000)]);
    await wait(10);
    expect(srv.memberCount('h')).toBe(0);
    raw.destroy();
  }, 5000);
});
