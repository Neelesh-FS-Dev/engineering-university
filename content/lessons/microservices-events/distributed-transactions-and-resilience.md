---
id: L027
slug: distributed-transactions-and-resilience
module: microservices-events
order: 3
day: 17
title: "Distributed transactions, timeouts, retries and circuit breakers"
summary: "Why two-phase commit blocks and why most systems choose sagas, how to bound every remote call with a timeout, how to retry safely with exponential backoff and full jitter, and how circuit breakers and load shedding stop one slow dependency from taking the whole system down. The resilience helpers are implemented and unit-tested in src/lib/resilience.ts."
difficulty: advanced
prerequisites: [L013, L012]
tags: [resilience, retries, timeouts, circuit-breaker, backoff, jitter, two-phase-commit, sagas, load-shedding]
related: [L013, L016, L012]
status: drafted
quiz:
  - question: "Why does two-phase commit block when a participant fails after voting yes?"
    options:
      - "The network is always slow."
      - "A prepared participant must wait for the coordinator's decision, so it holds its locks until the coordinator recovers."
      - "Participants cannot store data."
      - "Two-phase commit uses a single database."
    answer: 1
    explanation: "After voting yes, a participant cannot decide alone. It keeps its locks until it hears commit or abort, so a coordinator failure at the wrong time leaves resources locked."
  - question: "Why use full jitter in exponential backoff?"
    options:
      - "It makes retries deterministic."
      - "It spreads retries from many clients so they do not all hit the dependency at the same instant."
      - "It removes the need for a retry limit."
      - "It lets retries ignore timeouts."
    answer: 1
    explanation: "Without jitter, clients that failed together retry together, creating synchronised spikes. Random delays within the backoff cap spread the load."
  - question: "A circuit breaker is open. What should a request do?"
    options:
      - "Wait for the dependency to recover, with no limit."
      - "Fail fast, or use a fallback, without calling the dependency."
      - "Retry the dependency ten times."
      - "Call the dependency anyway so the breaker can see the result."
    answer: 1
    explanation: "An open breaker stops calls so the failing dependency can recover and callers do not hold resources waiting. After a cool-down, it lets a trial call through (half-open)."
interview:
  - question: "Why do most microservice systems avoid two-phase commit across services?"
    level: advanced
    answer: "Two-phase commit needs all participants to be reachable and to hold locks until the coordinator decides. A slow or failed participant blocks others, and a coordinator failure after prepare can leave locks held until recovery. It couples the availability of services that should be independent, and many modern stores and brokers do not support it. Sagas accept eventual consistency, with compensations for failures, and keep each service's transactions local."
    signal_source: author
    follow_ups:
      - "When is two-phase commit still reasonable?"
      - "What is the difference between the coordinator and the participants?"
  - question: "How do you set timeouts and retries for a call to a downstream service?"
    level: advanced
    answer: "Set a timeout shorter than the caller's own deadline, so the caller can respond or fall back. Retry only errors that are safe to retry (connection failures, 503, 429 with Retry-After) and only operations that are idempotent. Use exponential backoff with full jitter and a small attempt limit, and cap total time so retries do not exceed the caller's deadline. Budget retries across the system: a retry at every layer multiplies load during an outage."
    signal_source: author
    follow_ups:
      - "Why does a retry at every layer cause a retry storm?"
      - "How do you know an operation is safe to retry?"
  - question: "How does a circuit breaker interact with load shedding and bulkheads?"
    level: advanced
    answer: "A circuit breaker stops calls to a failing dependency so that callers fail fast. Bulkheads limit how many resources (threads, connections, concurrent calls) one dependency can consume, so one slow dependency cannot exhaust the pool for everything. Load shedding rejects work when the service itself is overloaded, prioritising important requests. Together they contain failures: the breaker protects the caller, the bulkhead protects the shared pool, and shedding protects the service from its own overload."
    signal_source: author
    follow_ups:
      - "How do you choose the breaker's failure threshold?"
      - "What do you return to a caller whose request was shed?"
references:
  - title: "Pattern: Circuit Breaker"
    source: microservices.io (Chris Richardson)
    url: https://microservices.io/patterns/reliability/circuit-breaker.html
    type: article
    difficulty: intermediate
    why: "The breaker states and how they are used between services."
  - title: "Timeouts, retries and backoff with jitter"
    source: AWS Builders' Library
    url: https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/
    type: article
    difficulty: advanced
    why: "Why full jitter reduces contention and how retries amplify load."
  - title: "CircuitBreaker"
    source: Martin Fowler
    url: https://martinfowler.com/bliki/CircuitBreaker.html
    type: article
    difficulty: intermediate
    why: "The original description of the circuit breaker pattern."
  - title: "Circuit Breaker pattern"
    source: Microsoft Azure Architecture Center
    url: https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker
    type: official-docs
    difficulty: intermediate
    why: "State transitions and monitoring guidance for breakers."
  - title: "Retry pattern"
    source: Microsoft Azure Architecture Center
    url: https://learn.microsoft.com/en-us/azure/architecture/patterns/retry
    type: official-docs
    difficulty: intermediate
    why: "When retries help, when they harm, and how to avoid retry storms."
  - title: "Two-phase commit protocol"
    source: Wikipedia
    url: https://en.wikipedia.org/wiki/Two-phase_commit_protocol
    type: article
    difficulty: intermediate
    why: "The phases of 2PC and the blocking failure case described in the lesson."
  - title: "Handling Overload"
    source: Google SRE Book
    url: https://sre.google/sre-book/handling-overload/
    type: book
    difficulty: advanced
    why: "Load shedding and graceful degradation under overload."
  - title: "Addressing Cascading Failures"
    source: Google SRE Book
    url: https://sre.google/sre-book/addressing-cascading-failures/
    type: book
    difficulty: advanced
    why: "How failures spread between services and the patterns that contain them."
---

## What is it

Distributed transactions try to make a change that spans several systems atomic: either every participant commits, or none does. Two-phase commit (2PC) is the classic protocol. Resilience is the set of techniques that keep a system working when its dependencies are slow or failing: timeouts that bound waiting, retries that recover from transient failure, circuit breakers that stop calls to a dependency that is down, and bulkheads and load shedding that contain overload.

## Why does it exist

Every remote call can fail or hang, and a call that hangs holds memory, threads and connections. When one dependency slows down, callers wait, their pools fill, and the failure spreads to services that never called the slow one. Distributed transactions address the consistency part of the problem, and resilience addresses the availability part. Both trade something away, and the choice is a design decision.

## Prerequisites

- You should know sagas, compensations and the outbox from [Lesson L013](/learn/microservices-events/microservices-sagas-and-the-outbox).
- You should know idempotency and the error contract from [Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting).
- Knowledge of event delivery from [Lesson L016](/learn/microservices-events/kafka-partitions-and-idempotent-consumers) helps with the retry discussion.

## How it works internally

**Two-phase commit.** A coordinator asks each participant to prepare (vote yes or no). If all vote yes, the coordinator logs a commit decision and tells everyone to commit; otherwise it tells everyone to abort. A participant that has voted yes must keep its locks and wait for the decision. If the coordinator fails after the votes and before sending the decision, participants are blocked until it recovers. The [Wikipedia article on two-phase commit](https://en.wikipedia.org/wiki/Two-phase_commit_protocol) describes the phases and the blocking case.

**Why sagas are the usual alternative.** A saga commits each step locally and undoes completed steps with compensations, as Lesson L013 explains. Nothing is held while a remote participant is slow, and each service stays available on its own. The cost is that the system is inconsistent for a while, and the compensation logic must be correct.

**Timeouts.** Every remote call needs a deadline. Without one, a hung dependency holds the caller indefinitely. A timeout should be shorter than the caller's own deadline, so the caller can still respond. The helper `withTimeout` in `src/lib/resilience.ts` rejects when the work does not finish in time. It does not cancel the underlying work: the server may still complete the operation, which is why retries must be idempotent.

**Retries with backoff and jitter.** A transient failure often succeeds on a second attempt. Retry the call after a delay that grows exponentially, capped at a maximum, with full jitter: the actual delay is a random value between zero and the cap. Jitter spreads retries from many clients, as the [AWS builders' library on timeouts, retries and jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) explains. `withRetry` implements this with a fixed attempt limit and an `isRetryable` predicate.

**Circuit breakers.** A breaker counts failures. After a threshold, it opens and rejects calls immediately. After a cool-down it becomes half-open and lets a trial call through: success closes it, failure opens it again. [Martin Fowler's article on circuit breakers](https://martinfowler.com/bliki/CircuitBreaker.html) gives the original description.

**Bulkheads and load shedding.** A bulkhead gives each dependency its own bounded pool of connections or concurrency, so one slow dependency cannot take all the workers. Load shedding rejects requests when the service is saturated, usually with a fast 503 or 429, which keeps latency bounded for the requests that are accepted. The [Google SRE book chapter on handling overload](https://sre.google/sre-book/handling-overload/) covers the reasoning, and the [chapter on cascading failures](https://sre.google/sre-book/addressing-cascading-failures/) covers how failures spread.

## Step-by-step execution flow

A checkout service calls a pricing service with a 300 millisecond timeout, retries up to three times, and uses a breaker:

1. The call starts. The timeout timer starts at 300 ms.
2. The pricing service responds with 503 after 50 ms. The error is retryable, so the caller waits a random delay between 0 and 50 ms (the first cap, `baseMs` = 50).
3. The second attempt times out at 300 ms. The caller waits a random delay between 0 and 100 ms (the second cap).
4. The third attempt succeeds. The breaker records a success and stays closed.
5. If failures had reached the threshold instead, the breaker would open, and the next calls would fail immediately with a fallback price from cache.

## Architecture

```mermaid
flowchart LR
  C[Checkout] --> T[Timeout 300 ms]
  T --> R[Retry: backoff + full jitter, max 3]
  R --> CB{Circuit breaker}
  CB -->|closed| P[Pricing service]
  CB -->|open| F[Fallback: cached price]
  P -->|slow or failing| CB
```

The layers are composed: the timeout bounds each attempt, the retry bounds the attempts, and the breaker bounds the calls across requests.

## Real-world analogy

A building with fire doors. Each door (bulkhead) stops a fire in one section from spreading through the building. A smoke alarm with a sprinkler (circuit breaker) cuts off the source when it becomes dangerous, and resets after the area has cooled. A timer on the lift (timeout) prevents people from waiting forever for a car that is not coming. Retrying the lift is fine if the lift is working; calling it constantly during a fault only makes the queue longer for everyone.

## Practical example

The helpers are in `src/lib/resilience.ts` and are tested in `tests/resilience.test.ts`. The nine tests cover retry success, no retry for non-retryable errors, the attempt limit, the jitter cap, timeout success and timeout failure, and the breaker's closed, open, half-open and reopen transitions. They run in about 25 milliseconds with a fake clock and no real waiting.

```ts
import { createCircuitBreaker, withRetry, withTimeout } from '@/lib/resilience';

const pricingBreaker = createCircuitBreaker({ failureThreshold: 5, resetMs: 10_000 });

export async function getPrice(sku: string): Promise<number> {
  return pricingBreaker.call(() =>
    withRetry(
      () => withTimeout(fetchPrice(sku), 300), // bound each attempt
      { attempts: 3, baseMs: 50, maxMs: 1000, isRetryable: isTransient },
    ),
  );
}
```

The breaker wraps the retry, so the retries count as one failure toward the threshold only when they all fail. That choice is deliberate: it means the breaker reacts to sustained failure, not to a single unlucky request. Teams sometimes place the breaker inside the retry instead, which makes it trip faster; both designs appear in practice, and the choice should be stated.

## Production-level code examples

The safe-retry decision is the part teams most often get wrong. Retry only errors that are transient and only operations that are idempotent:

```ts
export function isTransient(err: unknown): boolean {
  if (err instanceof Response) return err.status === 429 || err.status === 503;
  if (err instanceof Error && /ECONNRESET|ETIMEDOUT|timed out/.test(err.message)) return true;
  return false; // validation errors, 4xx and unknown failures are not retried
}
```

This classifier is a sketch: it was not executed against a real HTTP service. The `withRetry` and `withTimeout` helpers it feeds were tested as described above.

A `POST` that creates an order is safe to retry only with an idempotency key (see [Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting)). Without one, a timeout after the server acted creates a duplicate.

## Trade-offs

- **Sagas versus 2PC.** Sagas keep services available and independent, but expose inconsistent intermediate states and need compensation design. 2PC gives atomicity at the cost of blocking and coupling.
- **Retry count versus latency.** More attempts raise the chance of success and the total time a request can take.
- **Breaker sensitivity.** A low threshold protects the dependency quickly but trips on noise; a high one tolerates noise but protects slowly.
- **Fail fast versus waiting.** Failing fast returns errors sooner; waiting gives a dependency time to recover but holds resources.

## Performance implications

- A timeout must be set from measured latency. A timeout below the normal p99 causes false failures and extra retries.
- Retries multiply load during an outage. Three attempts at each of three layers is 27 calls per user request. Retry at one layer, or budget retries across the system.
- Bulkheads cost capacity: each pool is smaller. Size them from measured concurrency.
- A breaker that is open serves its fallback quickly, which protects latency but may serve stale data; measure how often the fallback is used.

## Security considerations

- Timeouts and breakers do not authenticate anything. A fallback must not return data the caller is not authorised to see.
- Retries can amplify an attack against a dependency. Rate limits and breakers protect the dependency from its callers, including attackers.
- Error messages from timeouts and breakers can reveal internal topology. Return generic messages to clients and log details.

## Scalability considerations

- Load shedding is what keeps a service responsive under more load than it can handle. Shed early, at the edge, before expensive work starts.
- Bulkheads and per-dependency pools let each dependency scale on its own.
- Breakers are usually per instance. A fleet of instances can each take time to trip; a shared breaker state needs a shared store and has its own latency.
- A dependency that never recovers under load needs capacity, not retries.

## Common mistakes

- **No timeout on a remote call.** A hang becomes a resource leak.
- **Retrying non-idempotent writes.** Duplicate effects follow.
- **Retries without jitter.** Synchronised retries cause spikes.
- **Retries at every layer.** Load multiplies during the outage that retries are meant to survive.
- **Breakers that never reset.** The dependency is considered down long after it recovered.
- **Treating 2PC as a default.** It couples availability across services.

## Edge cases and failure scenarios

- **A timed-out request still completes on the server.** The client sees failure, the server did the work. Retries must be idempotent, or the caller must look up the result by key.
- **A half-open trial call hangs.** Without its own timeout, the breaker stays half-open with a stuck call; every call should have a timeout.
- **Clock jumps.** Breaker cool-downs use a monotonic clock where possible; a wall-clock jump can close or open the breaker early.
- **The coordinator fails in 2PC after prepare.** Participants hold locks until recovery. Operators may need manual resolution, which is why sagas are preferred.
- **Retry budget exhausted.** The system must return an error quickly rather than queue more retries.

## Debugging and troubleshooting

1. **Measure timeouts per dependency.** A rising timeout rate points at the dependency or the network.
2. **Count retries per request.** A high retry rate means the dependency is degraded even if requests succeed.
3. **Watch breaker state.** Frequent open and half-open transitions suggest a threshold that is too sensitive or a dependency that flaps.
4. **Check pool saturation.** Bulkhead rejections or queue waits show where capacity is short.
5. **Trace one slow request.** Its spans show which attempt was slow and how long each wait lasted.

## Best practices

- Set a timeout on every remote call, shorter than the caller's own deadline.
- Retry only transient errors and only idempotent operations.
- Use exponential backoff with full jitter and a small attempt limit.
- Budget retries across layers, and retry at one layer where possible.
- Wrap each dependency in a breaker and a bulkhead, with a defined fallback.
- Shed load at the edge when saturated, and return a clear status.
- Prefer sagas to two-phase commit across services.

## Frequently asked questions

**Is two-phase commit ever the right choice?** Within a single system with a few reliable participants and a need for atomicity, it can be. Across independently deployed services, sagas are the usual choice.

**How many retries are enough?** Usually two or three for transient failures, with total time bounded by the caller's deadline.

**Should the breaker wrap the retry or the other way round?** Both are used. Wrapping the retry counts sustained failure; wrapping each attempt reacts faster. State the choice.

**What should a fallback return?** Something the caller can use and is allowed to show: a cached value, a default, or a clear degraded response. Never data the caller is not authorised to see.

## Interview questions

**Q: Why do most microservice systems avoid two-phase commit?**
It blocks participants that have voted yes until the coordinator decides, couples the availability of independent services, and is not supported by many stores. Sagas accept eventual consistency with compensations.

**Q: How do you set timeouts and retries for a downstream call?**
Timeout shorter than the caller's deadline. Retry only transient, idempotent operations, with exponential backoff, full jitter, a small attempt limit and a shared retry budget.

**Q: How do breakers, bulkheads and load shedding fit together?**
The breaker stops calls to a failing dependency. The bulkhead limits the resources one dependency can use. Load shedding rejects work when the service is saturated. Each protects a different part of the system.

## Practical assignment

1. Run `npx vitest run tests/resilience.test.ts`. Add a test that a retry does not start after the caller's total deadline has passed.
2. Write a small HTTP service that fails 50% of the time and a client that calls it with and without jitter. Count the requests per second in each case and report the peak.
3. Add a bulkhead (a counting semaphore with a queue limit) in front of one dependency and show that a slow dependency cannot take all worker slots.
4. For one of your own services, list every remote call and state its timeout, its retry policy, its breaker and its fallback. Find the calls that have none.

## Revision notes

- Two-phase commit: prepared participants hold locks until the coordinator decides. It blocks; sagas are the usual alternative.
- Every remote call needs a timeout shorter than the caller's deadline.
- Retry only transient, idempotent operations: exponential backoff with full jitter, a small limit, a shared budget.
- Circuit breaker: closed, open after threshold, half-open after cool-down, closed on success.
- Bulkheads contain a slow dependency; load shedding protects an overloaded service.
- A timed-out call may still have succeeded on the server; retries need idempotency.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
