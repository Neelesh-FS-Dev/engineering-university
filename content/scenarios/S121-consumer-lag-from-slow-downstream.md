---
id: S121
title: "A message consumer falls hours behind because it calls a slow downstream service for every message"
difficulty: intermediate
module: microservices-events
scale_assumptions: "Hypothetical: a consumer reads 1,500 messages per second at peak; each message calls a fraud-scoring service that takes 40 ms; the consumer handles one message at a time. Numbers are for this exercise."
status: drafted
---

## Problem

Lag on the consumer grows during peak hours. Each message waits for a synchronous call to a slow downstream service, so the consumer can process only about 25 messages per second, far below the 1,500 arriving.

## Constraints

- Messages must be processed in order per key.
- The downstream service has its own capacity limit and must not be overwhelmed.
- Lag must recover within the same day it builds.

## Naive approach

Add more consumer instances.

## Why it fails

Partitions cap the useful number of consumers for a topic. If the topic has 12 partitions, a thirteenth instance does nothing, and the downstream limit is shared by every instance.

## Possible solutions

1. **Batch the downstream calls.** Send messages to the scoring service in batches where its API supports them, which cuts the number of calls.
2. **Bounded concurrency within a partition** for messages with different keys, while keeping order per key.
3. **Separate the slow step** into its own stage with a queue, so the consumer records the message and the scoring result arrives later.
4. **Raise the partition count** if the topic is the limit, planned as a change because it affects key ordering.

Use option 1 first, option 2 for concurrency, and option 3 when the downstream step can be asynchronous.

## Recommended architecture

- Consumer reads batches, groups by key, and calls scoring in batches with a concurrency limit.
- Scoring results written with the message offset or ID, so reprocessing is safe ([Lesson L016](/learn/microservices-events/kafka-partitions-and-idempotent-consumers)).
- Lag dashboard per partition.

## Execution flow

1. The consumer fetches a batch of 500 messages.
2. It sends scoring requests in batches of 50 with at most eight in flight.
3. Results are written in one transaction with the offsets, so a crash repeats only uncommitted work.

## Trade-offs

- Batching adds latency for each message and complicates error handling for partial batch failures.
- Concurrency across keys breaks global order; per-key order is what usually matters.

## Edge cases

- **One failing message** in a batch must not block the rest; use a dead-letter path.
- **Downstream rate limits** must be respected; the concurrency bound is the control.

## Failure recovery

- A backlog is drained by temporarily raising the downstream limit only if it has headroom; otherwise the backlog waits.

## Testing strategy

- Load test with a fake scoring service of 40 ms latency; assert throughput meets the peak rate.
- Assert that messages with the same key are processed in order under concurrency.

## Interview cross-questions

1. Why don't more consumers always help? (Answer: each partition is read by one consumer in a group, so the partition count caps parallelism.)
2. How do you keep order per key while processing concurrently? (Answer: run different keys in parallel, but keep each key's messages sequential.)
3. Why commit offsets with results? (Answer: otherwise a crash can skip work or repeat it without a record.)
