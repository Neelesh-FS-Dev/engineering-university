---
id: S131
title: "One Kafka partition holds most of the traffic because the message key is the country code"
difficulty: intermediate
module: microservices-events
scale_assumptions: "Hypothetical: a topic with 24 partitions keyed by country; one country produces 70 percent of events; that partition's consumer lags by minutes while others are idle. Numbers are for this exercise. Kafka was not run in this repository; partitioning behaviour is described from the Kafka documentation."
status: drafted
---

## Problem

The consumer for one partition is hours behind while the rest are nearly idle. The key chosen for ordering maps most traffic to one partition, so adding consumers does not help.

## Constraints

- Events for one entity must stay in order.
- Load must be spread across consumers.
- Changing the key affects ordering guarantees for existing consumers.

## Naive approach

Add more consumers to the group.

## Why it fails

A partition is read by one consumer in a group. Extra consumers beyond the partition count do nothing, and the hot partition's consumer is still the bottleneck.

## Possible solutions

1. **Choose a key with more cardinality** that still gives the ordering needed, such as order ID or customer ID rather than country.
2. **Split the hot key** by adding a sub-key when ordering allows, so the traffic spreads across partitions while each sub-key stays ordered.
3. **Separate topics** for very large producers, so one producer's volume does not share partitions with others.

Use option 1 when ordering is per entity, option 2 when a single entity is hot, and option 3 when one source dominates.

## Recommended architecture

- Key chosen from the entity whose order matters, not from a coarse attribute.
- Partition-level lag dashboard, so skew is visible.
- A key-distribution check before changing producers.

## Execution flow

1. Producers key events by order ID; traffic spreads across partitions.
2. Events for one order remain in one partition, preserving order.
3. Lag per partition stays even across consumers.

## Trade-offs

- Changing the key reorders history for consumers that depended on the old key; plan a cutover.
- More keys mean more distinct streams to monitor.

## Edge cases

- **A genuinely hot single entity**, such as one large customer, still lands on one partition; option 2 is the only spread.
- **Repartitioning** the topic changes which partition a key maps to; do it with a migration plan.

## Failure recovery

- If one partition lags, temporarily raising that consumer's resources helps only within that partition's ceiling.

## Testing strategy

- Replay a day's keys through the partitioner and assert no partition exceeds its target share.
- Assert events for one key stay in order under the new key.

## Interview cross-questions

1. Why don't extra consumers help? (Answer: each partition is consumed by one member of a group at a time.)
2. What does a key guarantee? (Answer: events with the same key go to the same partition, in order.)
3. Why not key by a random value? (Answer: it spreads load but loses per-entity order.)
