---
id: S091
title: "One slow WebSocket client delays updates to every other client in its room"
difficulty: advanced
module: realtime
scale_assumptions: "Hypothetical: a room with 5,000 clients; one client on a poor connection has a send buffer that fills; the server sends each message to every client in sequence and awaits each send. Numbers are for this exercise."
status: drafted
---

## Problem

When one client's connection slows, messages to the whole room arrive late for everyone. The server writes to clients one after another, and a blocked write holds up the rest of the loop.

## Constraints

- A slow client must not slow fast ones.
- Clients that cannot keep up must still be served eventually or disconnected.
- Message order per client must be preserved.

## Naive approach

Loop over the room and `await` each client's send.

## Why it fails

The loop waits for each send to complete. A send that blocks on a full buffer delays every later client in the loop.

## Possible solutions

1. **Non-blocking send per client**, queuing messages for each client separately, so one queue's backlog does not delay the others.
2. **Bounded per-client queue.** When a queue exceeds its limit, drop the oldest messages, mark the client as behind, and send a resync signal. The replay approach in [Lesson L015](/learn/realtime/websockets-and-realtime-systems) gives the client a way to catch up.
3. **Disconnect persistent laggards** after a threshold, so the client reconnects and resumes cleanly.

Use all three. Separate queues isolate the slow client, the bound limits memory, and disconnection cleans up the worst cases.

## Recommended architecture

- Each connection has its own outbound queue and a writer.
- The room publish step enqueues to each queue without waiting for the socket.
- Queue length and drop counts are metrics.

## Execution flow

1. A message is published; it is enqueued for each of the 5,000 clients.
2. Writers send from their own queues; the slow client's writer is blocked but others continue.
3. When the slow client's queue overflows, it receives a resync message and its backlog is cleared.

## Trade-offs

- Per-client queues use memory; a room of 5,000 needs its bounds set carefully.
- Dropping messages requires the client to handle resync.

## Edge cases

- **Large messages** fill buffers faster; cap message size.
- **Ordering across queues** is not guaranteed; sequence numbers let clients order what they receive.

## Failure recovery

- If many clients lag at once, the server is undersized for the room; scale out gateways and shard rooms.

## Testing strategy

- One client with a blocked socket and 4,999 fast clients; assert fast clients receive each message within the target.
- Assert the laggard's queue never exceeds its bound.

## Interview cross-questions

1. Why does `await` in a loop cause head-of-line blocking? (Answer: each iteration waits for the previous client's send before the next begins.)
2. Why bound the queue? (Answer: an unbounded queue turns a slow client into a memory leak.)
3. What is the resync signal for? (Answer: it tells a client that messages were dropped, so it can fetch the current state.)
