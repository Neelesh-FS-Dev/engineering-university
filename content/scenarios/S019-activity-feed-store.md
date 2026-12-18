---
id: S019
title: "Choosing a store for a social activity feed with 300 million events a day"
difficulty: advanced
module: databases
scale_assumptions: "Hypothetical: 300 million events a day, about 3,500 writes per second on average and 15,000 at peak; each user reads their feed about 20 times a day; events are kept for 90 days. Numbers are for this exercise."
status: drafted
---

## Problem

The team must choose storage for an activity feed: each user sees recent events from people they follow. The current single PostgreSQL table cannot keep up with writes, and queries that join follows to events are slow.

## Constraints

- Writes must be durable and quick.
- Reading one user's feed must take under 100 ms at p95.
- Retention of 90 days, with cheap deletion of old data.

## Naive approach

Keep one events table and run a join of follows and events for each feed read, ordered by time.

## Why it fails

The join touches every followed user's recent events for every read. At 20 reads per user per day, the read rate multiplies the join cost. Deleting 90-day-old data in one table also causes the bloat described in [Scenario S018](/scenarios/S018).

## Possible solutions

1. **Fan-out on write.** When an event is created, append its ID to each follower's feed list. Reads become a single ordered range read. Costly for accounts with millions of followers.
2. **Fan-out on read.** Merge recent events from followees at read time. Cheap writes, expensive reads.
3. **Hybrid.** Fan out on write for most users, and on read for accounts with very many followers, merging them at query time.

Use option 3 for real systems. Each option has a known cost, and the hybrid bounds both.

## Recommended architecture

- Events in an append-only store partitioned by day, so deleting old data drops a partition.
- A feed store keyed by user with recent IDs, sorted by time, in a store built for ordered range reads.
- A queue between event creation and fan-out, with idempotent consumers ([Lesson L016](/learn/microservices-events/kafka-partitions-and-idempotent-consumers)).

## Execution flow

1. An event is written to the partitioned events store and published.
2. Fan-out workers append its ID to the feed of each follower who is not a high-follower account.
3. A feed read fetches the newest IDs for the user, fetches event bodies, and merges followees who were read on demand.

## Trade-offs

- Fan-out on write makes feed reads fast and writes amplified; a celebrity post triggers millions of writes.
- Partitioning by day makes retention cheap but makes queries across all time more expensive.

## Edge cases

- **Unfollow** must remove future items and ideally past ones from the feed view; filter at read time as well.
- **Deleted events** must disappear from feeds; use a tombstone check at read time.

## Failure recovery

- A fan-out backlog delays feeds but loses nothing if the queue is durable; rebuild a user's feed from the events store if a feed list is corrupted.

## Testing strategy

- Load test writes at 15,000 per second and reads at the expected rate, with p95 targets per endpoint.
- A test with a high-follower account asserts the hybrid switches to read-time merge.

## Interview cross-questions

1. Why not one join at read time? (Answer: the cost multiplies with followees and read rate.)
2. What is the cost of fan-out on write? (Answer: write amplification proportional to follower count.)
3. Why partition events by day? (Answer: retention becomes dropping a partition, not deleting rows.)
