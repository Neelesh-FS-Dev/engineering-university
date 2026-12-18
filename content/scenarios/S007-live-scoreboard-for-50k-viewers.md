---
id: S007
title: "A live match scoreboard for 50,000 viewers reconnects in a storm after a goal"
difficulty: advanced
module: realtime
scale_assumptions: "Hypothetical: 50,000 concurrent viewers on 10 gateway instances; a score update is published about once a minute; 10% of clients drop and reconnect within 5 seconds of a network blip. Numbers are for this exercise."
status: drafted
---

## Problem

A brief network problem at a stadium disconnects 5,000 viewers. They reconnect at once, each asks for every event since its last message, and the gateways and the event store are overwhelmed. Scores are delayed for everyone.

## Constraints

- A viewer who reconnects must see the current score within a few seconds.
- Reconnects must not stop live updates for viewers who stayed connected.
- Replay must be bounded, so one slow client cannot consume the store.

## Naive approach

On reconnect, the client sends its last event number and the server replays everything since then from the database.

## Why it fails

- Thousands of replay queries run at the same moment, against the same rows.
- A client that was gone for a long time asks for a huge replay, most of which it does not need.
- The gateway that gets the reconnects also serves live traffic, so replay delays live fan-out.

## Possible solutions

1. **Resume with a bounded buffer and a gap signal.** Keep the last few hundred events per match in memory or a fast store. If the client's sequence is inside the buffer, replay the gap; otherwise send a gap message and a snapshot. This is the design in [Lesson L015](/learn/realtime/websockets-and-realtime-systems), and the replay buffer in `src/lib/replay-buffer.ts` implements the gap rule.
2. **Snapshot first.** For score-like state, the server can send the current state as one message, instead of the history of changes. Clients that only need the latest value never replay.
3. **Jittered reconnect.** Clients reconnect with exponential backoff and random delay, so they do not arrive as one wave.

Use option 2 for state that only matters now, option 1 for event streams where order matters, and option 3 everywhere.

## Recommended architecture

- Gateways hold sockets and subscribe to a per-match channel.
- The last events and the current snapshot for each match live in a fast store, not in the primary database.
- Reconnect handling goes through a separate queue or pool, so it cannot starve live fan-out.

## Execution flow

1. The blip disconnects 5,000 clients. Their reconnects are spread over a few seconds by jittered backoff.
2. Each reconnect sends its last sequence. Most are inside the buffer and receive a short replay. Those outside receive a gap and the snapshot.
3. Live fan-out continues for the 45,000 clients that never disconnected.

## Trade-offs

- A small buffer is cheap but forces more snapshots. A large buffer costs memory per match.
- Snapshots can be slightly ahead of the last event a client has seen, so clients must ignore events whose sequence they have already applied.

## Edge cases

- **Score changes twice during a reconnect.** The client applies events in sequence order; the snapshot wins if it is newer.
- **Gateway crash during a goal.** Clients reconnect to other gateways and resume from their last sequence.
- **Slow client on a bad network.** Its send queue is bounded; it is disconnected rather than allowed to hold memory.

## Failure recovery

- If the fast store is down, gateways serve the last known snapshot in memory with a stale flag, and the UI shows the time of the last update.

## Testing strategy

- Simulate 5,000 clients reconnecting within 2 seconds, and measure p99 time to first correct score.
- Verify that clients outside the buffer receive a gap and a snapshot, not an unbounded replay.
- Measure live fan-out latency for the clients that stayed connected during the storm.

## Interview cross-questions

1. Why not always send the full snapshot on reconnect? (Answer: that is fine for score-like state; for ordered event streams, the client needs the events to build its own state.)
2. Why jitter the reconnects in the client? (Answer: without it, the thundering herd is the outage.)
3. How do you know the buffer size is right? (Answer: measure how far behind reconnecting clients usually are, and set the buffer to cover the 99th percentile.)
