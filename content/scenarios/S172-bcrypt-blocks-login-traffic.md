---
id: S172
title: "Login requests queue behind each other and every other endpoint slows down during a login spike"
difficulty: intermediate
module: js-ts-internals
scale_assumptions: "Hypothetical: a Node service hashes passwords with a synchronous function costing about 150 ms of CPU per call; a login spike brings 200 logins per second. Numbers are for this exercise."
status: drafted
---

## Problem

A synchronous password hash blocks the event loop for about 150 ms per login. During a spike, the loop is busy hashing, and unrelated endpoints time out too.

## Constraints

- Password hashing must stay strong and expensive enough to resist guessing.
- Other requests must not wait for login work.
- Capacity under spikes must be known.

## Naive approach

Use the synchronous hash function because it is simpler.

## Why it fails

A synchronous call holds the only thread until it returns. Every other request waits, and the wait grows with the number of logins.

## Possible solutions

1. **Use the asynchronous version** of the hash function, which runs on the libuv thread pool and does not hold the event loop.
2. **Bound concurrent hashing** with a dedicated limit, so a spike queues logins instead of exhausting the pool.
3. **Rate limit login attempts** per account and per address ([Scenario S110](/scenarios/S110)).
4. **Move hashing to a worker** for very high volumes.

Use options 1 and 2 together. Option 3 is required for security. Option 4 suits very large deployments.

## Recommended architecture

- Asynchronous hashing with a concurrency limit sized to the CPU cores.
- Login returns a clear retry response when the queue is full.
- Metrics for hashing time and queue depth.

## Execution flow

1. A login arrives; hashing waits its turn in the bounded queue.
2. The hash runs off the event loop; other requests continue.
3. If the queue is full, the login gets 503 with `Retry-After`.

## Trade-offs

- Bounded queues reject some legitimate logins during a spike.
- Work in the thread pool competes with other pool users; size the pool with that in mind.

## Edge cases

- **Hash cost parameters** must be tuned to the hardware; a faster machine may need a higher cost.
- **Password change and reset** use the same hashing and the same limit.

## Failure recovery

- A spike is handled by the queue and the rate limit; scaling out adds capacity.

## Testing strategy

- Send 200 logins per second with a fast endpoint measured alongside; assert the fast endpoint's latency stays within its target.
- Assert the queue rejects work beyond its limit with 503.

## Interview cross-questions

1. Why does a synchronous hash hurt other requests? (Answer: it occupies the only JavaScript thread for its whole duration.)
2. Why keep the hash expensive? (Answer: the cost is what slows guessing; cheapening it weakens every stored password.)
3. What does the concurrency limit protect? (Answer: the rest of the service from being starved by hashing work.)
