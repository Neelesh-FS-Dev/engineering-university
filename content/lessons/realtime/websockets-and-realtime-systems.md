---
id: L015
slug: websockets-and-realtime-systems
module: realtime
order: 1
day: 14
title: "WebSockets and real-time systems: heartbeats, rooms and resume"
summary: "How a WebSocket connection is opened and kept alive, how to fan events out to rooms, why clients must resume from a sequence number after a reconnect, and how a heartbeat removes dead connections. The server, room hub and replay buffer are implemented in src/lib and tested against a real ws server."
difficulty: intermediate
prerequisites: [L001, L012, L002]
tags: [websocket, realtime, heartbeat, pub-sub, rooms, reconnect, sequence-numbers, backpressure]
related: [L012, L016, L027]
status: drafted
quiz:
  - question: "What does a WebSocket start as, before it switches protocols?"
    options:
      - "A raw TCP stream with no HTTP at all."
      - "An HTTP GET request with Upgrade and Sec-WebSocket-Key headers, answered with 101 Switching Protocols."
      - "A DNS lookup for the room name."
      - "A POST request carrying a JSON body."
    answer: 1
    explanation: "The client sends an HTTP upgrade request. A 101 response switches the same TCP connection to the WebSocket framing protocol (RFC 6455)."
  - question: "Why does a server need a heartbeat if the TCP connection is already open?"
    options:
      - "TCP connections never close."
      - "A peer that vanished without closing (network loss, sleeping laptop) keeps the socket open for a long time; a ping that goes unanswered reveals it."
      - "Heartbeats make the browser faster."
      - "Heartbeats replace authentication."
    answer: 1
    explanation: "Without application traffic, the server cannot tell a silent peer from a dead one. Periodic ping and pong frames let it detect and drop dead connections."
  - question: "A client reconnects after 40 seconds and sends lastSeq = 812. The server's buffer starts at 900. What should happen?"
    options:
      - "Send events 813 onwards from memory, which no longer exists."
      - "Tell the client it has a gap so it reloads its state, instead of pretending the history is complete."
      - "Drop the connection silently."
      - "Replay the whole history from seq 1."
    answer: 1
    explanation: "Events 813 to 899 were evicted, so the server cannot send a complete history. A gap signal lets the client fetch a fresh snapshot, then resume."
interview:
  - question: "How would you design a live notification feed for millions of users?"
    level: advanced
    answer: "Keep the connection layer stateless with respect to business data: gateway servers hold sockets, and a pub/sub layer (or a per-room log) delivers events to the gateways that hold the interested sockets. Each socket subscribes to the rooms it needs. Events carry sequence numbers per room, so reconnects resume from lastSeq; old events beyond a retention window produce a gap signal and a snapshot fetch. Set heartbeats, cap per-connection buffers so slow consumers are dropped rather than blocking others, and shard gateways horizontally behind a load balancer that supports long-lived connections."
    signal_source: author
    follow_ups:
      - "What happens to every connected client if one gateway restarts?"
      - "How do you handle a client that reads too slowly?"
  - question: "Why use WebSockets rather than polling or Server-Sent Events?"
    level: intermediate
    answer: "Polling wastes requests when nothing changes and adds latency equal to the interval. WebSockets give full-duplex messaging over one connection, which suits chat, collaborative editing and games where clients also send frequent messages. Server-Sent Events are simpler and work well over HTTP for one-way server-to-client streams, with built-in reconnection and resume via the Last-Event-ID header. Choose SSE for one-way feeds, WebSockets when the client must send often, and polling when updates are rare and latency does not matter."
    signal_source: author
    follow_ups:
      - "What do proxies and load balancers need to support for WebSockets?"
      - "How does SSE's Last-Event-ID help with resume?"
  - question: "A WebSocket server's memory grows steadily. How do you investigate?"
    level: advanced
    answer: "Check connection count against expected concurrency, then whether closed sockets are removed from rooms and subscription maps (a missing close handler leaks membership). Inspect per-connection buffers: a slow client with an unbounded send queue holds memory for every message. Check the heartbeat: dead connections that are never detected keep their state alive. Take heap snapshots over time and compare retained sizes by class. Fix by bounding queues, dropping slow consumers, and cleaning state on close and on heartbeat failure."
    signal_source: author
    follow_ups:
      - "What is backpressure in a WebSocket server, and how does ws expose it?"
      - "How would you test that connections are cleaned up?"
references:
  - title: "RFC 6455: The WebSocket Protocol"
    source: IETF
    url: https://datatracker.ietf.org/doc/html/rfc6455
    type: rfc
    difficulty: advanced
    why: "The handshake, framing, and the ping and pong control frames used for heartbeats."
  - title: "Ping and Pong frames (RFC 6455, section 5.5.2)"
    source: IETF
    url: https://datatracker.ietf.org/doc/html/rfc6455#section-5.5.2
    type: rfc
    difficulty: intermediate
    why: "The exact rule that a pong must echo the ping payload, which the heartbeat relies on."
  - title: "The WebSocket API"
    source: MDN Web Docs
    url: https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API
    type: official-docs
    difficulty: beginner
    why: "The browser API, its events, readyState values and close codes."
  - title: "Using server-sent events"
    source: MDN Web Docs
    url: https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events
    type: official-docs
    difficulty: beginner
    why: "The one-way alternative to WebSockets and its built-in reconnect and Last-Event-ID resume."
  - title: "HTML Living Standard: Server-sent events"
    source: WHATWG
    url: https://html.spec.whatwg.org/multipage/server-sent-events.html
    type: spec
    difficulty: advanced
    why: "The normative definition of reconnection and event IDs for SSE."
  - title: "ws: a Node.js WebSocket library"
    source: GitHub (websockets)
    url: https://github.com/websockets/ws
    type: repo
    difficulty: intermediate
    why: "The library used in the lesson, including ping, pong, terminate and bufferedAmount."
  - title: "Socket.IO"
    source: GitHub (socketio)
    url: https://github.com/socketio/socket.io
    type: repo
    difficulty: intermediate
    why: "A higher-level library with rooms and reconnection, for comparison with plain ws."
  - title: "WebSocket Security Cheat Sheet"
    source: OWASP
    url: https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html
    type: official-docs
    difficulty: intermediate
    why: "Origin validation, authentication on the upgrade, and message validation."
---

## What is it

A WebSocket is a long-lived, full-duplex connection between a client and a server, running over a single TCP connection after an HTTP upgrade. Either side can send messages at any time, in small frames, without a new request for each message. It is standardised in [RFC 6455](https://datatracker.ietf.org/doc/html/rfc6455) and exposed in browsers through the [WebSocket API](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API).

A real-time system built on WebSockets must handle more than the socket. It must decide who receives which event, keep working when clients reconnect, and remove connections that have silently died.

## Why does it exist

Polling asks the server "anything new?" on a timer. It is wasteful when nothing changes and slow when something does. WebSockets let the server push as soon as an event happens, and let the client send without a separate request. That matters for chat, collaborative editing, live dashboards, multiplayer state and notifications.

## Prerequisites

- You should understand HTTP requests, status codes and TCP connections ([Lesson L001](/learn/networking-browser/from-url-to-rendered-page)).
- You should know Node's event loop and how callbacks and promises interleave ([Lesson L002](/learn/js-ts-internals/event-loop-and-async-execution)).
- Error contracts from [Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting) apply to the messages you send.

## How it works internally

**The handshake.** The client sends a GET request with `Upgrade: websocket`, `Connection: Upgrade`, a random `Sec-WebSocket-Key` and a version. The server answers `101 Switching Protocols` with an `Sec-WebSocket-Accept` value derived from the key. From then on, the same TCP connection carries WebSocket frames, not HTTP.

**Frames and control messages.** Data is sent in frames with an opcode: text, binary, close, ping or pong. Ping and pong are control frames. A peer that receives a ping must answer with a pong carrying the same payload. Browsers answer pings automatically; server libraries such as `ws` expose a `pong` event.

**Heartbeat.** A socket whose peer vanished (a phone lost signal, a laptop slept, a router dropped state) can look open for minutes. The server sends a ping every interval. If the previous ping was not answered by the time the next one is due, the server terminates the socket. The code in `src/lib/realtime-server.ts` marks each socket alive when a pong arrives, and terminates sockets still marked dead at the next tick.

**Rooms and fan-out.** A room is a named set of members. Publishing an event to a room sends it to each member. The hub in `src/lib/room-hub.ts` keeps membership per room and removes a member on close.

**Sequence numbers and resume.** Each event in a room gets an increasing sequence number. The client remembers the last number it processed. On reconnect it sends that number, and the server sends everything after it. The replay buffer in `src/lib/replay-buffer.ts` keeps a bounded number of recent events. If the client's number is older than the oldest event kept, the server cannot give a complete history and sends a gap signal, so the client reloads a snapshot instead.

**Backpressure.** A client that reads slowly does not stop the server from sending. Messages queue in memory on the server. `ws` exposes `bufferedAmount` on each socket; a server should drop or disconnect a client whose queue passes a limit, rather than let one slow reader consume memory for everyone.

## Step-by-step execution flow

1. A browser opens `wss://app.example/ws?room=orders&lastSeq=812`. The load balancer passes the upgrade request through to a gateway.
2. The gateway completes the handshake. It joins the socket to room `orders` and asks the hub for events after 812.
3. The buffer holds events from 900 onwards, so the gateway sends a gap message. The client fetches a snapshot of current state, then resumes from the snapshot's sequence number.
4. The gateway pings every 25 seconds. The client's browser answers automatically.
5. An order event is published. The hub assigns sequence 941 and sends it to every member of `orders`.
6. The client's network drops. The gateway's next ping gets no pong, so the gateway terminates the socket and removes the client from the room.

## Architecture

```mermaid
flowchart LR
  C1[Client] -->|wss, room, lastSeq| LB[Load balancer]
  C2[Client] --> LB
  LB --> G1[Gateway 1: sockets, heartbeat]
  LB --> G2[Gateway 2: sockets, heartbeat]
  P[Publisher service] -->|event| PS[(Pub/sub or room log)]
  PS --> G1
  PS --> G2
```

Gateways hold sockets and nothing else of business value. Publishers do not know which sockets exist. The log stores recent events so that reconnects can resume.

## Real-world analogy

A radio station with a recent-broadcasts archive. Listeners tune in to a channel and hear live programmes as they go out. A listener who lost signal for a minute can ask the archive for what they missed, as long as it is still kept. If they were away for a week and the archive has been cleared, they are told so and get the current schedule instead. A station that checks each receiver periodically drops the ones that have been switched off without telling anyone.

## Practical example

The server and its tests are in the repository. The server accepts `?room=<name>&lastSeq=<n>`, sends missed events first, then live events, and drops silent clients. The integration test covers five behaviours with a real `ws` server:

| Test | What it checks | Result |
|---|---|---|
| Broadcast | Two clients in one room both receive the event | Pass |
| Resume | Client that saw seq 1 receives 2, 3, then live 4 | Pass |
| Gap | Client behind a buffer of 2 receives a gap message | Pass |
| Close cleanup | Membership drops to 0 after the client closes | Pass |
| Heartbeat | Raw socket that never answers pings is removed | Pass (about 1 second) |

The replay buffer and hub have six further unit tests in `tests/replay-buffer.test.ts`.

## Production-level code examples

The core of the gateway, as implemented in `src/lib/realtime-server.ts`:

```ts
wss.on('connection', (ws, req) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const room = url.searchParams.get('room') ?? 'default';
  const lastSeq = Number(url.searchParams.get('lastSeq') ?? '0') || 0;

  const send = (seq: number, payload: unknown) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ seq, payload }));
  };
  const { missed, leave } = hub.join(room, send, lastSeq);
  if (missed.kind === 'gap') ws.send(JSON.stringify({ type: 'gap', oldestAvailable: missed.oldestAvailable }));
  else for (const e of missed.entries) send(e.seq, e.payload);

  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('close', leave);
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) { ws.terminate(); continue; } // missed the previous ping
    ws.isAlive = false;
    ws.ping();
  }
}, heartbeatMs);
```

Two details matter. `leave` is attached to `close`, so membership is removed however the socket ends. The heartbeat terminates rather than closes: a dead peer will not complete a close handshake, so `close()` could wait forever.

## Trade-offs

- **WebSocket versus Server-Sent Events.** SSE is one-way, works through ordinary HTTP infrastructure and reconnects natively. WebSockets are bidirectional, but every proxy on the path must support long-lived upgraded connections.
- **Sticky sessions versus shared state.** If a room lives in one gateway's memory, a client must reach that gateway. Shared pub/sub avoids stickiness, at the cost of another system to run.
- **Retention versus resume window.** A longer buffer lets clients resume after longer outages, at more memory and storage cost.
- **Heartbeat interval.** Short intervals detect dead peers quickly and cost traffic and battery on mobile; long intervals do the opposite.

## Performance implications

- Each socket costs memory for its state and its send queue. Measure the per-connection footprint under load before choosing instance sizes.
- Serialise an event once and send the same string to every member of a room. The implementation above calls `JSON.stringify` per member; for large rooms, serialise once.
- A broadcast to 100,000 members is 100,000 socket writes. Shard large rooms across gateways.
- Message size matters more than message count for many workloads; send deltas, not full state.

## Security considerations

- Authenticate the handshake. Check the session or token before joining a room, and check that the user may read that room. The query string in the example is for illustration: do not trust a room name from the client without an authorisation check.
- Validate origin on the upgrade request to prevent cross-site WebSocket hijacking; browsers do not apply same-origin rules to WebSocket connections.
- Limit message size and rate per connection. One client should not be able to flood a room.
- Use `wss://` (TLS) in production. Plain `ws://` exposes messages to anyone on the path.

## Scalability considerations

- Gateways scale horizontally, but each holds open connections, so measure connections per gateway rather than requests per second.
- Load balancers and proxies need idle timeouts longer than the heartbeat interval, or they close quiet connections.
- Deployments drop connections. Rolling restarts need a drain step, and clients need jittered reconnect delays so that thousands do not reconnect at once.
- Use a shared log or pub/sub system when events come from many services, so any gateway can serve any room.

## Common mistakes

- **No heartbeat.** Dead connections accumulate and receive messages nobody reads.
- **No close handler for membership.** Rooms keep stale members and leak memory.
- **Trusting the client's room name.** Anyone can join any room.
- **Unbounded send queues.** One slow client exhausts memory.
- **Reconnecting without a delay.** A restart causes a thundering herd of reconnects.
- **Assuming delivery order across rooms.** Ordering holds within a room's sequence only.

## Edge cases and failure scenarios

- **Gateway crash.** Its sockets close; clients reconnect to other gateways with their lastSeq and resume.
- **Client sleeps and wakes.** The heartbeat removes it; on wake, it reconnects and resumes.
- **Event published during a reconnect.** The client receives it either as a missed event or as a live event. The sequence number lets the client ignore duplicates.
- **Server restart with sequence reset.** A client that sends a lastSeq beyond the server's latest gets a gap signal and reloads, as the replay buffer handles.
- **Proxy idle timeout.** A quiet connection is closed by a proxy between heartbeats. Set the proxy timeout above the heartbeat interval.

## Debugging and troubleshooting

1. **Check the handshake.** A 101 response means the upgrade worked; a 400 or 426 usually means the proxy does not forward upgrades.
2. **Count connections per gateway.** Compare with expected concurrency; a rising count with flat traffic suggests leaks.
3. **Watch for close codes.** Code 1006 means the connection dropped without a close frame, typical of network loss or a proxy timeout.
4. **Trace missed events.** Log the lastSeq a client sends on reconnect and whether a gap was returned.
5. **Simulate a dead peer.** Use a raw TCP client that answers no pings, as the integration test does, and confirm the server removes it.

## Best practices

- Authenticate and authorise the handshake, and validate the origin.
- Heartbeat every connection; terminate what does not answer.
- Put a sequence number on every room event and resume from it.
- Send a gap signal when history is not complete, and let the client load a snapshot.
- Bound per-connection queues and drop slow consumers.
- Remove members on close, and test that cleanup happens.
- Reconnect with exponential backoff and jitter.

## Frequently asked questions

**Do I need Socket.IO?** Not necessarily. Socket.IO adds rooms, reconnection and fallbacks on top of WebSockets. Plain `ws` is smaller and makes the protocol explicit; choose based on what you need to build yourself.

**Are WebSocket messages guaranteed to arrive?** Within a live connection, TCP delivers in order. Across a disconnect, messages can be lost, which is why sequence numbers and resume exist.

**Can WebSockets go through any proxy?** Most modern proxies and load balancers support them, but idle timeouts and buffering settings often need changes.

**Should every update be a WebSocket message?** No. Send small change events over the socket and let clients fetch large or rarely used data through normal requests.

## Interview questions

**Q: Design a live notification feed for millions of users.**
Stateless gateways hold sockets. A pub/sub layer or a per-room log delivers events to the gateways with interested sockets. Sequence numbers per room make reconnects resume. Heartbeats remove dead sockets, bounded queues drop slow consumers, and a gap signal covers events beyond retention.

**Q: WebSockets, SSE or polling?**
Polling for rare updates where latency does not matter. SSE for one-way server streams over ordinary HTTP. WebSockets when clients also send often.

**Q: Memory grows steadily on a gateway. What do you check?**
Connection count against expected load, membership cleanup on close, unbounded send queues, and heartbeat coverage. Take heap snapshots over time to find what is retained.

## Practical assignment

1. Run `npx vitest run tests/realtime.integration.test.ts tests/replay-buffer.test.ts`. Break the heartbeat (remove the `terminate` call) and confirm the heartbeat test fails.
2. Add authentication: reject the upgrade unless a token is valid, using the `verifyClient` option of `WebSocketServer`.
3. Add a bounded send queue: if `ws.bufferedAmount` exceeds 1 MB, terminate that client. Write a test with a client that stops reading.
4. Write a client with exponential backoff and jitter that reconnects with its lastSeq and processes events exactly once.

## Revision notes

- WebSocket: HTTP upgrade (101), then frames on the same TCP connection.
- Ping and pong detect dead peers. Terminate sockets that missed a ping.
- Rooms: membership per room; remove members on close.
- Sequence numbers per room allow resume after reconnect.
- If the requested history was evicted, send a gap and let the client reload.
- Bound send queues; slow consumers are dropped, not waited for.
- Authenticate and check origin on the upgrade.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
