---
id: S177
title: "Loading three years of historical events into a live channel makes every subscriber's screen jump for ten minutes"
difficulty: advanced
module: realtime
scale_assumptions: "Hypothetical: a live activity channel pushes each new event to all subscribers; a backfill job republishes 40 million historical events into the same channel; 30,000 subscribers are connected. Numbers are for this exercise."
status: drafted
---

## Problem

A backfill republishes historical events into the live channel. Subscribers receive a flood of old events, their screens refresh constantly, and real-time updates are delayed behind the backlog.

## Constraints

- Live subscribers must receive current events promptly.
- Backfill must still complete.
- Historical data must reach storage and search, not necessarily live clients.

## Naive approach

Republish at a slower rate.

## Why it fails

A slower flood is still a flood. Clients still receive events they do not need, and the channel's capacity is shared with live traffic for much longer.

## Possible solutions

1. **Separate the backfill path** from the live channel. Backfill writes directly to storage and indexes, and never publishes to live subscribers.
2. **Tag historical events** so clients and gateways can ignore them for live display.
3. **Rate limit** any remaining republish work against the channel's capacity.

Use option 1 as the rule. Options 2 and 3 are guards.

## Recommended architecture

- Live events published to the realtime channel; backfill writes to storage and the search index only.
- Clients receive live updates and fetch history on demand.
- A separate backfill metric for progress.

## Execution flow

1. The backfill reads historical records and writes them to storage and the index.
2. Live subscribers see only new events from the live publisher.
3. When a client opens the history view, it queries storage.

## Trade-offs

- Clients that expected to see history in the live feed must fetch it on demand.
- Two write paths need a shared definition of an event, so they do not diverge.

## Edge cases

- **Events that are both historical and live** (late arrivals) must be recorded once; deduplicate by event ID.
- **Ordering** between backfill and live writes matters for the index; use the event time.

## Failure recovery

- A backfill that failed partway resumes from its checkpoint without touching the live channel.

## Testing strategy

- Run a backfill with 30,000 subscribers connected; assert no messages are published to the live channel.
- Assert a late event arriving during backfill is stored once.

## Interview cross-questions

1. Why does a backfill harm live clients? (Answer: it uses the same delivery path and its volume crowds out real-time updates.)
2. Why separate the write paths? (Answer: historical work should not share capacity or semantics with live work.)
3. How does a client see history? (Answer: by querying storage when it asks, not by receiving it in the live stream.)
