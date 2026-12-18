---
id: S063
title: "A customer receives the same order confirmation email three times after a worker crash"
difficulty: intermediate
module: microservices-events
scale_assumptions: "Hypothetical: 200,000 order confirmations a day; the email worker reads from a queue with at-least-once delivery; the email provider call takes up to 8 seconds and sometimes succeeds after the worker times out. Numbers are for this exercise."
status: drafted
---

## Problem

The email worker sends the confirmation, then crashes before acknowledging the message. The queue redelivers it, and the worker sends again. Some customers receive three copies.

## Constraints

- Each order produces one confirmation, even with crashes and redeliveries.
- The provider has no built-in deduplication for this use.
- Sending must not be lost either.

## Naive approach

Acknowledge the message before sending.

## Why it fails

Acknowledging first means a crash after the ack loses the email. Acknowledging after sending means a crash before the ack repeats it. Either order has a failure window.

## Possible solutions

1. **Idempotency key sent to the provider.** Many email providers accept a client-supplied key that deduplicates within a time window; check the provider's documentation before relying on it.
2. **Record the send before calling the provider**, with status `sending`, then update to `sent`. A redelivery that finds `sending` checks the provider's status, or uses the key.
3. **Outbox-driven sending** with a unique constraint on order and message type, as in [Lesson L013](/learn/microservices-events/microservices-sagas-and-the-outbox).

Use option 3 with option 1 where the provider supports it. Option 2 is the fallback when neither is available.

## Recommended architecture

- A unique row per order and message type in an emails table.
- The worker claims a row with a conditional update, sends with the row's ID as the provider key, and marks it sent.
- A sweep finds rows stuck in `sending` for longer than the provider's timeout.

## Execution flow

1. The worker claims the row for order 9001; the claim succeeds.
2. It calls the provider with key `order-9001-confirmation`, then crashes before marking sent.
3. The redelivery finds the row in `sending`; it retries with the same key, and the provider deduplicates; the row becomes `sent`.

## Trade-offs

- A provider key that expires after a window can still duplicate a very late retry; the sweep must stop retries after that window.
- Extra table writes for each email.

## Edge cases

- **Provider accepted but the response was lost**: the key handles it.
- **Customer changed their address** between the first and retried send; the retry uses the stored address, which is correct for a confirmation.

## Failure recovery

- Duplicates that reach customers are logged with the provider's message IDs so support can explain them.

## Testing strategy

- Kill the worker after the provider call, before the ack; assert one email at the provider with the same key.
- Run ten concurrent workers on the same message; assert one provider call per key.

## Interview cross-questions

1. Why is the order of ack and send a problem? (Answer: each order leaves a failure window that either loses or repeats the email.)
2. What does a client idempotency key do? (Answer: it lets the provider recognise a repeat of the same request.)
3. Why keep a unique row per order and type? (Answer: it prevents two workers from both starting the same send.)
