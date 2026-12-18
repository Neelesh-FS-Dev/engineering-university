---
id: S006
title: "Checkout succeeds on payment, then shipping fails, and the saga stops halfway"
difficulty: advanced
module: microservices-events
scale_assumptions: "Hypothetical: 300 checkouts per minute at peak; the shipping service fails 2% of requests and is down for 10 minutes once a week; compensations must complete within one hour. Numbers are for this exercise."
status: drafted
---

## Problem

A checkout runs inventory reservation, payment and shipping creation in sequence. Payment succeeds, shipping fails, and the compensation for payment (a refund) fails too because the payment provider times out. The order is in an inconsistent state and the customer sees "order failed" while their card shows a charge.

## Constraints

- Every failed checkout must end in a consistent, known state: either completed or fully compensated.
- Customers must not be charged for orders they did not receive.
- Compensation actions must be retryable and safe to repeat.

## Naive approach

Call the three services in order inside one request handler. On an error, call the compensations for the steps that succeeded, once, and return an error to the customer.

## Why it fails

- A compensation that fails is not retried, so the refund is lost.
- A crash in the handler between steps loses the list of what succeeded.
- A timeout from the payment provider does not tell you whether the charge happened.

## Possible solutions

1. **Orchestrated saga with durable state.** Store each step's status in a saga table. The orchestrator resumes from the table after a crash, and retries compensations until they succeed or need intervention. The runner in `src/lib/saga.ts` shows the ordering; the durable state is the missing part.
2. **Idempotent steps and compensations.** Each call carries a key derived from the saga ID and step name, so retries return the original result.
3. **Escalation.** A compensation that keeps failing moves the saga to a manual queue with an alert, instead of retrying forever.

Use all three together. The idempotency keys make retries safe; the durable state makes crashes survivable; escalation handles the cases that need a person.

## Recommended architecture

- The orchestrator writes `saga_id, step, status` before and after each call.
- Payment uses an idempotency key. A timeout is resolved by querying the provider with that key before any retry or refund.
- Refunds are retried with backoff and a maximum age; after that, the saga is escalated.

## Execution flow

1. The orchestrator records `reserve: started`, calls inventory, records `reserve: done`.
2. It calls payment with key `checkout-123-charge`. The call times out. It queries the provider by that key: the charge exists, so it records `charge: done`.
3. Shipping fails. The orchestrator records `ship: failed` and runs compensations in reverse: refund (with key `checkout-123-refund`), then release stock.
4. The refund times out. The orchestrator queries by key, finds it did not happen, retries with backoff, and succeeds.
5. The saga is marked `compensated`, and the customer is notified.

## Trade-offs

- A saga table adds a write per step. It is worth the cost for money-moving workflows.
- Asynchronous steps reduce the time a customer waits but make the outcome harder to show immediately.

## Edge cases

- **The provider has no lookup by key.** Store the provider's charge ID as soon as it is returned, and use that for queries.
- **Compensation is not possible** (for example, an email already sent). Place such steps last, or make them the final commit step.
- **Two orchestrator instances pick up the same saga.** Use a lease or a row lock on the saga before executing a step.

## Failure recovery

- A saga in `needs-intervention` appears in a queue with its full state and the actions already taken.
- An operator can resume, compensate or mark the saga resolved, and each action is logged.

## Testing strategy

- Unit test the runner's compensation order (already covered in `tests/saga.test.ts`).
- Kill the orchestrator after each step and assert that a restart finishes the saga without duplicate charges.
- Make the refund fail for the first three attempts and assert it succeeds on the fourth.

## Interview cross-questions

1. What does an idempotency key on a payment call protect against? (Answer: a retry after a timeout cannot charge the customer twice.)
2. Why not use two-phase commit across the three services? (Answer: the services are independent and a blocked participant would hold locks; see [Lesson L027](/learn/microservices-events/distributed-transactions-and-resilience).)
3. When does a saga need human intervention? (Answer: when a compensation cannot succeed automatically within its allowed window.)
