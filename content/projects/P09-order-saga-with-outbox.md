---
id: P09
title: "Order saga with outbox"
difficulty: advanced
modules: [microservices-events, databases, transactions-locking, cicd-observability]
summary: "Coordinate inventory, payment and shipping for an order with a durable saga, compensations, an outbox for events, and tests that kill the orchestrator mid-flight."
status: drafted
---

## Problem

Checkout spans three services that each own their data. A failure in one step must leave the order either completed or fully compensated, and the events other services depend on must match the database.

## Requirements

- Saga steps: reserve stock, charge, create shipment; compensations in reverse.
- Durable saga state so a restarted orchestrator resumes ([Lesson L013](/learn/microservices-events/microservices-sagas-and-the-outbox)).
- Events published exactly when their database change commits, using the outbox.
- Retries use the timeout and backoff rules from [Lesson L027](/learn/microservices-events/distributed-transactions-and-resilience).

## Architecture

- Orchestrator with a saga table keyed by saga ID.
- Each service with its own database, idempotent endpoints keyed by saga and step.
- Outbox tables and a relay using `FOR UPDATE SKIP LOCKED` ([Lesson L010](/learn/transactions-locking/isolation-locking-and-idempotency)).
- Escalation queue for compensations that keep failing.

## Key decisions to record

- Orchestration versus choreography for this flow.
- Which steps are compensable, and what is done for the ones that are not.
- Saga timeout: the longest a checkout may stay in progress.

## Milestones

1. The runner from `src/lib/saga.ts` wired to two real services.
2. Saga table and resume-after-crash.
3. Outbox and relay with a consumer that is idempotent.
4. Chaos test: kill the orchestrator after each step, then assert outcomes.

## Tests to write

- Compensation order for every failure point (`tests/saga.test.ts` covers the runner).
- Kill-and-resume after each step: no duplicate charge.
- Relay restart: duplicate publish is discarded by the consumer.
- Escalation: a permanently failing refund reaches the queue.

## Definition of done

The chaos test passes for every step, the pipeline runs it on each merge ([Lesson L021](/learn/cicd-observability/cicd-testing-and-release-safety)), and the saga's dashboard shows in-flight and escalated counts.

## Extensions

A second saga for returns, and a tool that replays escalated sagas after a fix.
