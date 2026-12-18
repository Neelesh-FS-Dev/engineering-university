---
id: S038
title: "A two-second dependency blip becomes a twenty-minute outage through retries"
difficulty: advanced
module: api-backend-architecture
scale_assumptions: "Hypothetical: a gateway calls a pricing service; each request retries three times immediately; the pricing service drops to half capacity for two seconds and then recovers; traffic is 3,000 requests per second. Numbers are for this exercise."
status: drafted
---

## Problem

The pricing service has a two-second slowdown. The gateway retries immediately, so load triples. The pricing service stays overloaded for twenty minutes after the slowdown ends, and customers see errors the whole time.

## Constraints

- A short dependency problem must cause a short user-visible problem.
- Retries must still recover from genuine transient errors.
- The fix must work without changing the pricing service.

## Naive approach

Retry each failed call three times with no delay.

## Why it fails

Retries add load exactly when the dependency has least capacity. Failed requests become three times as many new requests, so the queue never drains. This is a retry storm, and [Lesson L027](/learn/microservices-events/distributed-transactions-and-resilience) explains why retries must be budgeted.

## Possible solutions

1. **Exponential backoff with full jitter**, so retries spread out over time instead of arriving together.
2. **Retry budget** across the gateway: retries may add at most, say, 10 percent to the request rate; beyond that, fail fast.
3. **Circuit breaker** that stops calls after repeated failures and probes occasionally.

Use all three. Jitter spreads the load, the budget bounds it, and the breaker gives the dependency room to recover.

## Recommended architecture

- Client timeout shorter than the user-facing deadline.
- Retries only for idempotent calls and retryable errors.
- Breaker per dependency with a fallback to the last known price, flagged as stale.

## Execution flow

1. The blip starts; calls time out; retries start with a random delay.
2. The retry budget caps extra load at 10 percent; excess calls fail fast and use the fallback.
3. The breaker opens, probes after its reset time, and closes when the service is healthy.
4. Load returns to normal within seconds of recovery.

## Trade-offs

- Fallback prices may be stale for a few minutes; show the timestamp, or refuse checkout until fresh.
- Budgets reject some legitimate requests during an incident.

## Edge cases

- **Retries across several layers** multiply load. Budget at the outermost layer where possible.
- **Breaker flapping** between open and closed. Require several successes before closing.

## Failure recovery

- During an incident, an operator can disable retries for a dependency with a flag, which is a faster lever than a deploy.

## Testing strategy

- Chaos test: inject a two-second slowdown and assert the pricing service's request rate returns to normal within a fixed time.
- Measure retry count per request with and without the budget.

## Interview cross-questions

1. Why do immediate retries make outages longer? (Answer: they add load to a dependency that is already short of capacity.)
2. What does full jitter change? (Answer: it spreads retries randomly across the backoff window, so they do not arrive together.)
3. Why limit retries to idempotent calls? (Answer: a retry of a non-idempotent call can duplicate its effect.)
