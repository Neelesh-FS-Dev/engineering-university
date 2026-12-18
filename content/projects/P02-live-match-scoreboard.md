---
id: P02
title: "Live match scoreboard"
difficulty: advanced
modules: [realtime, backend-frameworks, redis-caching]
summary: "Push score updates to 50,000 viewers, survive a reconnect storm after a goal, and never serve a stale score for more than a few seconds."
status: drafted
---

## Problem

A sports site shows a live scoreboard. Scores change a few times a minute, but a goal triggers a burst of reconnects when viewers on a shaky network drop and return. Viewers who reconnect must see the current score within seconds.

## Requirements

- 50,000 concurrent viewers across several gateway instances.
- Each viewer receives every score change for the match they follow, in order.
- After a disconnect, a client resumes from its last sequence number or receives a snapshot.
- A slow client must not slow the others.

## Architecture

- WebSocket gateways that hold sockets and heartbeat them ([Lesson L015](/learn/realtime/websockets-and-realtime-systems)).
- A per-match replay buffer and current snapshot in Redis, so reconnects do not touch the primary database.
- A publish path from the scoring service to the gateways through a pub/sub channel per match.
- Client reconnect with exponential backoff and jitter.

## Key decisions to record

- Replay versus snapshot: when is the current score enough, and when does the event history matter?
- Buffer size: measure how far behind reconnecting clients usually are.
- Where the reconnect load goes: a path that cannot starve live fan-out.

## Milestones

1. One gateway, one match, one client, with sequence numbers.
2. Resume and gap handling, tested with the replay buffer.
3. Several gateways with a shared publish path.
4. A reconnect storm test: 5,000 clients reconnecting within two seconds.

## Tests to write

- Resume returns exactly the missed events (see `tests/realtime.integration.test.ts`).
- A client outside the buffer receives a gap message and a snapshot.
- Heartbeat removes a silent client and frees its room membership.
- Storm test: p99 time to a correct score under two seconds.

## Definition of done

The storm test passes, live clients receive updates within the latency target while the storm runs, and the runbook explains what to do when Redis is down.

## Extensions

Per-match chat, viewer counts with approximate counting, and a fallback to server-sent events for clients behind proxies that block WebSockets.
