---
id: S132
title: "A Java service's thread pool is exhausted because a blocking database call runs on the event-loop threads"
difficulty: advanced
module: java-jvm
scale_assumptions: "Hypothetical: a service with a small fixed pool of request threads; each request makes a blocking JDBC call that takes 150 ms; traffic is 800 requests per second. Numbers are for this exercise."
status: drafted
---

## Problem

Under load, all request threads are blocked waiting on the database. New requests queue, and even requests that do not touch the database time out. Throughput stops rising at a few hundred requests per second.

## Constraints

- Non-blocking callers must not wait for blocking work.
- Database concurrency must stay within the connection pool's limit.
- Changes must be incremental.

## Naive approach

Increase the thread pool size.

## Why it fails

Each blocked thread holds memory and scheduling cost. More threads raise contention, and the pool still runs out once concurrency exceeds the database's capacity.

## Possible solutions

1. **Isolate blocking work** on a separate bounded executor sized for the connection pool, so request threads do not block.
2. **Use asynchronous database drivers** where the stack supports them, so waiting does not hold a thread.
3. **Bulkhead** each dependency with its own pool and limit, so one slow dependency cannot exhaust all threads ([Lesson L027](/learn/microservices-events/distributed-transactions-and-resilience)).
4. **Reduce the database time** per request, with the index and query work from the indexing module.

Use option 1 for incremental change and option 2 when the stack supports it. Option 3 contains the damage. Option 4 is always worthwhile.

## Recommended architecture

- A dedicated executor for database calls, with a size equal to the pool's maximum.
- Request threads hand off work and receive results asynchronously.
- Metrics for queue length and wait time per executor.

## Execution flow

1. A request arrives on a request thread; it submits the database work to the bounded executor.
2. The executor runs the call while the request thread is free to serve other requests.
3. If the executor queue is full, the request fails fast with a 503 instead of waiting.

## Trade-offs

- Extra thread hops add latency for each call.
- Bounded queues shed load on purpose; the failure must be designed and visible.

## Edge cases

- **Context propagation** (tracing, security context) must cross the hand-off explicitly.
- **Transactions** that span the hand-off must stay on one thread or use a framework that supports it.

## Failure recovery

- A full queue is an alert, not a silent backlog; the team decides whether to scale or shed.

## Testing strategy

- Load test with a 150 ms database stub; assert request threads remain available and throughput matches the pool capacity.
- Assert requests beyond the queue limit receive 503 quickly.

## Interview cross-questions

1. Why isn't a bigger pool a fix? (Answer: more blocked threads add contention and memory without adding database capacity.)
2. What does a bulkhead do? (Answer: it limits how many resources one dependency can consume.)
3. Why fail fast? (Answer: a waiting request holds resources and makes the overload worse for everyone.)
