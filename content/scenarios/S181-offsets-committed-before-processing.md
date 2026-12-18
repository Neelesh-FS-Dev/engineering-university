---
id: S181
title: "Orders are silently skipped after a consumer crash because offsets were committed before the work was done"
difficulty: advanced
module: microservices-events
scale_assumptions: "Hypothetical: a consumer commits offsets on a timer every five seconds, independent of processing; processing a batch takes up to 20 seconds; about 300 orders are skipped per crash. Numbers are for this exercise. Kafka was not run in this repository; commit behaviour is described from the Kafka documentation."
status: drafted
---

## Problem

After a crash, some orders never reach the fulfilment service. The consumer's offsets had been committed ahead of the messages it had actually processed, so the restarted consumer resumed after them.

## Constraints

- No message may be skipped after a crash.
- Duplicate processing must be handled by idempotency.
- Throughput must not drop sharply.

## Naive approach

Keep automatic offset commits as they are.

## Why it fails

Automatic commits record that a message was delivered, which can happen before it is processed. A crash in between loses the message from the consumer's point of view.

## Possible solutions

1. **Commit offsets after processing**, only for messages whose effects are durable. The consumer's commit is then a statement that the work is done.
2. **Commit in batches** after each processed batch, which keeps the cost low while keeping the guarantee.
3. **Idempotent processing** so a redelivered message after a crash has no second effect ([Lesson L016](/learn/microservices-events/kafka-partitions-and-idempotent-consumers)).

Use options 1 and 3 together. Option 2 is the performance form of option 1.

## Recommended architecture

- Automatic commit disabled.
- Each batch processed, its effects written, then offsets committed.
- Processed-message records keyed by the message ID.

## Execution flow

1. The consumer reads a batch and processes each message, writing effects.
2. After the batch's effects are committed, the offsets are committed.
3. A crash during processing replays the batch; idempotent writes keep the result correct.

## Trade-offs

- Replays after a crash repeat work; the idempotency layer makes that safe.
- Large batches increase replay size; keep batches moderate.

## Edge cases

- **Effects in an external system** cannot share a transaction with the offset commit; use idempotent calls with keys ([Scenario S063](/scenarios/S063)).
- **Rebalances** during a batch must not commit offsets for work not finished.

## Failure recovery

- A gap found in fulfilment is closed by replaying from the last committed offset, with the duplicates handled by the processed-message records.

## Testing strategy

- Kill the consumer between processing and commit; assert on restart no order is skipped and no order is duplicated in effect.
- Assert offsets are never committed ahead of the last completed batch.

## Interview cross-questions

1. What does a committed offset mean? (Answer: the consumer has finished the work for messages up to that offset.)
2. Why are automatic commits risky? (Answer: they can record progress before the work is done.)
3. Why still need idempotency? (Answer: after a crash, messages are replayed, and the replay must not repeat effects.)
