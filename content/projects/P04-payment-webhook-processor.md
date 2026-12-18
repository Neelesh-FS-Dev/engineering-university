---
id: P04
title: "Payment webhook processor"
difficulty: advanced
modules: [auth-security, microservices-events, transactions-locking]
summary: "Accept payment provider webhooks safely: verify signatures, process each event exactly once, and send each customer one email."
status: drafted
---

## Problem

A payment provider sends webhooks for successful payments, refunds and disputes. Deliveries are retried, sometimes out of order, and the endpoint is on the public internet. Each event must have one effect, and an unverified request must have none.

## Requirements

- Verify the provider's signature over the raw body, and reject stale timestamps.
- Record each event ID in the same transaction as its effect.
- Respond within the provider's timeout; do the slow work asynchronously.
- Handle out-of-order events for the same order.

## Architecture

The design follows [Scenario S002](/scenarios/S002): verify, record, write an outbox row, return 200. A worker sends emails from the outbox ([Lesson L013](/learn/microservices-events/microservices-sagas-and-the-outbox)). Consumers of follow-on events are idempotent ([Lesson L016](/learn/microservices-events/kafka-partitions-and-idempotent-consumers)).

## Key decisions to record

- Raw-body capture before any JSON parsing.
- Event ordering: which fields decide that an event is newer.
- Retention of processed event IDs, longer than the provider's retry window.

## Milestones

1. Signature verification with fixed test vectors.
2. The processed-events table and the transactional effect.
3. The outbox and a worker with retries and a dead-letter state.
4. A replay test: the same signed payload, sent five times concurrently.

## Tests to write

- Bad signature: no database change.
- Timestamp outside the tolerance: rejected.
- Replay: one effect, one email.
- Crash between effect and outbox commit: nothing half-applied.

## Definition of done

Replay and crash tests pass, and the on-call runbook covers stuck outbox rows and signature failures.

## Extensions

Dispute workflows as sagas, and a replay tool that reprocesses events from the provider's log.
