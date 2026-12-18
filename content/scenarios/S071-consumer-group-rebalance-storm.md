---
id: S071
title: "Every deploy triggers a consumer group rebalance that pauses processing for four minutes"
difficulty: advanced
module: microservices-events
scale_assumptions: "Hypothetical: a topic with 48 partitions and 12 consumer instances; each instance takes about 20 seconds to start and processes batches of 500 messages; the session timeout is 10 seconds. Numbers are for this exercise. Kafka was not run in this repository; behaviour is described from the Kafka documentation."
status: drafted
---

## Problem

Each rolling deploy makes the consumer group rebalance several times. Processing stops for minutes, lag grows, and the rebalances themselves cause more rebalances because slow instances miss heartbeats.

## Constraints

- Deploys must still roll every instance.
- Lag must recover within the business target of ten minutes.
- Processing must remain idempotent through rebalances ([Lesson L016](/learn/microservices-events/kafka-partitions-and-idempotent-consumers)).

## Naive approach

Shorten the session timeout so dead consumers are found faster.

## Why it fails

A shorter timeout makes slow but healthy consumers look dead. They leave the group, triggering more rebalances, which slows the rest further.

## Possible solutions

1. **Static group membership**, so an instance that restarts with the same identity keeps its partitions without a full rebalance.
2. **Cooperative (incremental) rebalancing**, where only the partitions that move are revoked, while others keep processing.
3. **Smaller batches and a sensible poll interval**, so a consumer can heartbeat between batches. The poll loop must not block longer than the session timeout allows.
4. **Deploy in waves** with a pause between instances, so the group settles between steps.

Use options 1 and 2 as the main fixes, option 3 to keep heartbeats healthy, and option 4 as a rollout practice.

## Recommended architecture

- Static membership IDs derived from the instance's stable identity, such as its ordinal in a stateful set.
- Cooperative sticky assignment strategy.
- Batch size tuned so processing time per poll stays well under the timeout.

## Execution flow

1. An instance restarts with its static ID; the group recognises it and returns its partitions without a rebalance of all partitions.
2. Other instances keep processing their partitions during the restart.
3. Lag drains in the expected window.

## Trade-offs

- Static membership needs stable identities, which some platforms do not provide by default.
- Cooperative rebalancing needs client support; check the client library version.

## Edge cases

- **An instance that never returns** holds its partitions until the static membership timeout expires.
- **Long batch processing** causes a timeout even with static membership; measure per-batch time.

## Failure recovery

- If lag is large, scale out consumers temporarily; partitions cap the useful number of consumers.

## Testing strategy

- In a test cluster, restart one consumer and measure how many partitions move; assert only that consumer's partitions are reassigned with static membership.
- Assert no duplicate effects after rebalances, using the idempotent consumer test from the lesson.

## Interview cross-questions

1. What triggers a rebalance? (Answer: a consumer joins, leaves, or misses its heartbeat, changing the partition assignment.)
2. Why is a shorter timeout risky? (Answer: a busy consumer can be declared dead and trigger the storm it was meant to fix.)
3. What does cooperative rebalancing change? (Answer: partitions that do not move keep being processed during the rebalance.)
