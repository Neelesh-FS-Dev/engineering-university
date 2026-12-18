import { WebSocketServer, WebSocket } from 'ws';
import { createRoomHub } from '@/lib/room-hub';

/**
 * WebSocket endpoint: ?room=<name>&lastSeq=<n>. Missed events are sent first, then live ones.
 * A heartbeat pings every intervalMs and drops a socket that did not answer the previous ping,
 * so dead connections do not keep room membership forever.
 */
export function createRealtimeServer(opts: { port: number; capacity: number; heartbeatMs: number }) {
  const hub = createRoomHub<unknown>({ capacity: opts.capacity });
  const wss = new WebSocketServer({ port: opts.port });

  wss.on('connection', (ws: WebSocket & { isAlive?: boolean }, req) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const room = url.searchParams.get('room') ?? 'default';
    const lastSeq = Number(url.searchParams.get('lastSeq') ?? '0') || 0;

    const send = (seq: number, payload: unknown) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ seq, payload }));
    };
    const { missed, leave } = hub.join(room, send, lastSeq);
    if (missed.kind === 'gap') {
      ws.send(JSON.stringify({ type: 'gap', oldestAvailable: missed.oldestAvailable }));
    } else {
      for (const e of missed.entries) send(e.seq, e.payload);
    }

    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('close', leave);
  });

  const timer = setInterval(() => {
    for (const ws of wss.clients as Set<WebSocket & { isAlive?: boolean }>) {
      if (ws.isAlive === false) { ws.terminate(); continue; } // missed the last ping
      ws.isAlive = false;
      ws.ping();
    }
  }, opts.heartbeatMs);
  wss.on('close', () => clearInterval(timer));

  return {
    wss,
    publish: (room: string, payload: unknown) => hub.publish(room, payload),
    memberCount: (room: string) => hub.memberCount(room),
    close: () => new Promise<void>((resolve) => { clearInterval(timer); wss.close(() => resolve()); }),
    get port() { const a = wss.address(); return typeof a === 'object' && a ? a.port : 0; },
  };
}
