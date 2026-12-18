---
id: S138
title: "Every few minutes, requests time out for about 800 milliseconds, and the timeouts line up with garbage collection"
difficulty: advanced
module: java-jvm
scale_assumptions: "Hypothetical: a JVM service with a 6 GB heap holding a large in-memory cache; the request timeout is 500 ms; a full collection pauses the process for about 800 ms every six minutes. Numbers are for this exercise."
status: drafted
---

## Problem

Requests time out in short bursts every few minutes. The bursts match full garbage collection pauses. The large cache makes each collection long.

## Constraints

- Timeouts must stop for users.
- The cache's hit rate must not fall.
- The fix must be measurable with GC logs.

## Naive approach

Increase the request timeout.

## Why it fails

A longer timeout hides the symptom and lengthens the time users wait. The pause still happens, and the cache is still too large for the collector.

## Possible solutions

1. **Measure first** with GC logs and pause metrics, confirming the pauses match the timeouts.
2. **Reduce the live heap** by bounding the cache by size, with eviction, so each collection has less to trace.
3. **Choose a collector suited to large heaps** with shorter pauses, and tune it with measurements. The [OpenJDK documentation](https://docs.oracle.com/en/java/javase/21/gctuning/) describes the collectors and their trade-offs.
4. **Move the cache out of process** if it is shared or very large, such as to Redis ([Lesson L011](/learn/redis-caching/redis-caching-strategies-and-stampedes)).

Use 1 and 2 first, then 3 with measurements, and 4 if the cache must be large.

## Recommended architecture

- Cache with a maximum weight and eviction policy.
- GC logging and pause metrics in dashboards.
- Load tests that record pause times alongside request latency.

## Execution flow

1. GC logs confirm each full collection pauses the process for about 800 ms.
2. The cache is bounded to a size that keeps the live set well under the heap.
3. Pauses drop below the timeout; the timeout bursts stop.

## Trade-offs

- A smaller cache lowers the hit rate; measure the effect on database load.
- Collector changes affect throughput; test before adopting.

## Edge cases

- **Allocation spikes** under load can trigger pauses even with a small live set; watch allocation rates.
- **Native memory** outside the heap is not visible to the collector; monitor the process.

## Failure recovery

- A rollback of the cache size or collector setting is a configuration change, not a code change.

## Testing strategy

- Load test with GC logging; assert the maximum pause is below the request timeout.
- Assert the cache never exceeds its configured weight under a synthetic flood of keys.

## Interview cross-questions

1. Why do pauses cause timeouts? (Answer: requests arriving during a stop-the-world pause wait until it ends, and the wait can exceed the timeout.)
2. Why bound the cache? (Answer: the collector must trace live objects, so a larger live set means longer pauses.)
3. Why measure before tuning? (Answer: the cause may be elsewhere, and tuning the wrong thing wastes effort.)
