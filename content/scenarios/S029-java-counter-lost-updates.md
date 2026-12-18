---
id: S029
title: "A Java service reports request counts that are lower than the access log"
difficulty: intermediate
module: java-jvm
scale_assumptions: "Hypothetical: a service with 16 worker threads handles 8,000 requests per second; a plain int counter tracks requests for a dashboard; the access log count is the source of truth. Numbers are for this exercise."
status: drafted
---

## Problem

The dashboard counter is about 3 percent below the access log over a day. The counter is a plain `int` incremented by many threads with `count++`.

## Constraints

- The counter must be exact enough to match the log.
- The increment must stay cheap on the request path.

## Naive approach

```java
private int requests = 0;
void onRequest() { requests++; }
```

## Why it fails

`requests++` is three steps: read, add, write. Two threads can read the same value and both write value plus one, so one increment is lost. The [JVM memory model notes in Lesson L004](/learn/java-jvm/jvm-memory-model-and-concurrency) show the same lost update with `int++` compared against `AtomicInteger`.

## Possible solutions

1. **AtomicLong** with `incrementAndGet()`. One atomic instruction per increment, correct under contention.
2. **LongAdder** for very high contention, which spreads the count across cells and sums them on read.
3. **Synchronized method.** Correct but serialises every request on one lock.

Use `LongAdder` for a hot counter read rarely, and `AtomicLong` when each read must be exact.

## Recommended architecture

- A `LongAdder` per metric, exposed through a getter that sums cells.
- Dashboard reads take a snapshot; exact per-request matching is not needed for a dashboard, but the nightly reconciliation uses the log.

## Execution flow

1. Each request calls `adder.increment()`.
2. A scrape reads `sum()`, which may trail by a few increments in flight.
3. The reconciliation job compares daily sums with the log.

## Trade-offs

- `LongAdder.sum()` is not an atomic snapshot; it can miss in-flight increments. That is acceptable for dashboards.
- `AtomicLong` gives an exact value per read but contends under heavy load.

## Edge cases

- **Overflow** of `int` at about 2.1 billion. Use `long`.
- **Counters reset on restart.** Metrics systems handle counter resets; document it.

## Failure recovery

- If the dashboard and log disagree after a deploy, check that the counter type changed and that no old instances still report.

## Testing strategy

- Run 16 threads each incrementing 1,000,000 times; assert the `AtomicLong` and `LongAdder` totals are exact and the plain `int` total is not.
- Keep this as a regression test for the metric class.

## Interview cross-questions

1. Why is `count++` not atomic? (Answer: it is a read, an add and a write; another thread can interleave between them.)
2. When is `LongAdder` better than `AtomicLong`? (Answer: under contention, where spreading writes across cells removes the hot spot.)
3. Why is `synchronized` a poor default here? (Answer: it serialises the request path on one lock.)
