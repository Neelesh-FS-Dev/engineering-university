---
id: S039
title: "A partner sends 3,000 webhooks a minute and the endpoint times out"
difficulty: intermediate
module: api-backend-architecture
scale_assumptions: "Hypothetical: a partner sends 3,000 webhooks per minute in bursts; each webhook currently triggers a 400 ms database write and an external call; the partner retries after 10 seconds without a response. Numbers are for this exercise."
status: drafted
---

## Problem

The partner's bursts make the webhook endpoint slow. Responses take longer than the partner's 10-second timeout, so the partner retries, and the same events arrive several times.

## Constraints

- Acknowledge webhooks quickly and reliably.
- Process each event exactly once in effect.
- Do not lose events if the processing side is slow.

## Naive approach

Process the event fully inside the request and return 200 when done.

## Why it fails

Processing time adds directly to response time. Under bursts, the queue of requests grows, responses slow past the timeout, and retries add duplicate work.

## Possible solutions

1. **Acknowledge then process.** Validate the signature, store the raw event durably, return 202, and process from a queue. This is the outbox and consumer pattern in [Lesson L013](/learn/microservices-events/microservices-sagas-and-the-outbox).
2. **Idempotent processing** keyed by the partner's event ID ([Scenario S002](/scenarios/S002)).
3. **Concurrency limit** on the workers, so bursts queue rather than overload the database.

Use all three. Option 1 gives a fast response, option 2 makes duplicates harmless, and option 3 protects the database.

## Recommended architecture

- Endpoint: verify, insert into an inbox table with a unique event ID, return 202.
- Workers: read the inbox in batches, process with a concurrency limit, mark done.
- Duplicates from retries hit the unique constraint and return 202 without enqueueing.

## Execution flow

1. A burst of 50 webhooks arrives; each insert takes a few milliseconds and returns 202.
2. Workers drain the inbox at a steady rate the database can take.
3. A retry from the partner finds its event ID and returns 202 at once.

## Trade-offs

- Callers no longer learn the processing result synchronously; expose a status endpoint if they need it.
- The inbox table grows; purge processed rows after a retention window.

## Edge cases

- **Invalid events** should be rejected synchronously with 400, not accepted and failed later.
- **Worker backlog** grows during a long slowdown; alert on the oldest pending event age.

## Failure recovery

- A worker crash leaves rows pending; the next run processes them. Processing is idempotent, so a repeat is harmless.

## Testing strategy

- Send 3,000 events in one minute and assert every response is under one second and every event is processed once.
- Send one event three times and assert one inbox row.

## Interview cross-questions

1. Why 202 rather than 200? (Answer: the request is accepted for processing, not yet processed.)
2. Why the unique constraint on the event ID? (Answer: it makes a retry from the partner a no-op.)
3. What do you do with a permanently failing event? (Answer: move it to a dead-letter state after a bounded number of attempts and alert.)
