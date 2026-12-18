---
id: S151
title: "A refund compensation runs twice in a saga because the orchestrator retried after a timeout"
difficulty: advanced
module: microservices-events
scale_assumptions: "Hypothetical: an order saga with compensations that refund payments; the orchestrator retries a compensation when its response times out; the payment service completed the first refund. Numbers are for this exercise."
status: drafted
---

## Problem

A saga fails at shipping and runs its compensations. The refund call times out, so the orchestrator retries it. The payment service had already refunded, and the customer is refunded twice.

## Constraints

- Every compensation must be idempotent.
- Retries must not change the outcome of a completed step.
- Orchestrator state must survive restarts ([Lesson L013](/learn/microservices-events/microservices-sagas-and-the-outbox)).

## Naive approach

Retry compensations until they succeed.

## Why it fails

A retry after an unknown outcome repeats the action if the action is not idempotent. Timeouts do not tell the caller whether the first attempt happened.

## Possible solutions

1. **Idempotency key per saga step**, passed to the payment service, so the refund with the same key returns the original result.
2. **Record the compensation as done** in the saga log before calling, and check the result on retry.
3. **Compensations defined as absolute states**, such as "refund total for this order is X", rather than "refund X", so repeats converge.

Use option 1 as the mechanism, option 3 where the business allows, and option 2 for visibility.

## Recommended architecture

- Each saga step has an ID; compensations use the step ID as the key.
- The payment service stores the key with its result.
- The saga log shows each compensation's status and attempts.

## Execution flow

1. The refund for step 4 is requested with key `saga-123-step-4-refund`.
2. The response times out; the orchestrator does not know the outcome.
3. The retry uses the same key; the payment service returns the first refund's result, and no second refund is issued.

## Trade-offs

- Keys must be stored for as long as retries can occur.
- Absolute-state compensations need careful design when other changes happen in between.

## Edge cases

- **The provider refund fails** after the service records it: the service's record and the provider's must be reconciled.
- **Compensation that cannot succeed** is escalated after its budget, as in [Project P09](/projects/P09).

## Failure recovery

- A duplicate refund is found by reconciliation and reversed with a documented process.

## Testing strategy

- Force a timeout after the refund completes; assert one refund at the provider.
- Restart the orchestrator between attempts; assert the saga resumes without repeating completed compensations.

## Interview cross-questions

1. Why is a timeout ambiguous? (Answer: the caller cannot tell whether the action happened before the response was lost.)
2. What makes a compensation safe to retry? (Answer: idempotency, through a key or an absolute target state.)
3. Why log before calling? (Answer: after a crash, the log shows that an attempt may have happened.)
