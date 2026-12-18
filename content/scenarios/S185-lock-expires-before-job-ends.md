---
id: S185
title: "Two workers run the same nightly job at once because the Redis lock expired while the first was still working"
difficulty: advanced
module: redis-caching
scale_assumptions: "Hypothetical: a nightly job takes 4 to 12 minutes depending on data volume; the distributed lock has a 60-second expiry; a slow database pushes the job past the expiry. Numbers are for this exercise."
status: drafted
---

## Problem

The lock lasts sixty seconds, but the job sometimes runs for ten minutes. The lock expires, a second worker acquires it, and both run the job. Duplicate emails and totals appear.

## Constraints

- Only one worker may run the job at a time.
- A crashed worker must not block the job forever.
- The job must be safe if it does overlap.

## Naive approach

Increase the lock expiry to an hour.

## Why it fails

A longer expiry reduces overlap but does not remove it, and a crashed worker then blocks the job for an hour. The expiry is a guess about duration.

## Possible solutions

1. **Renew the lock while working**, extending its expiry on a timer, and stop the job if renewal fails. Redis locks built on `SET NX PX` need a safe renewal and release, as in [Lesson L011](/learn/redis-caching/redis-caching-strategies-and-stampedes).
2. **Fencing tokens**: each acquisition returns an increasing number that the job sends with its writes, so a stale worker's writes are rejected by the database.
3. **Make the job idempotent** per batch, so an overlap cannot double its effects ([Scenario S048](/scenarios/S048)).

Use options 2 and 3 for correctness and option 1 for liveness. The lock alone is not a guarantee.

## Recommended architecture

- Lock with an owner token, renewed every 20 seconds, released only by its owner.
- Writes carry the fencing token; the database rejects writes from an older token.
- Batches recorded as done, so a replay is harmless.

## Execution flow

1. Worker A acquires the lock and starts renewing it.
2. The job runs for ten minutes; renewals keep the lock.
3. If worker A stalls and loses the lock, its next write carries an old token and is rejected.

## Trade-offs

- Renewal adds a background timer that must stop when the job stops.
- Fencing needs the database to check tokens on each write.

## Edge cases

- **Clock pauses** during garbage collection can delay renewal past expiry; the fencing token protects the writes.
- **Release by a non-owner** must be impossible; use a compare-and-delete script.

## Failure recovery

- A crashed worker's lock expires; the next run starts and resumes from the batch checkpoints.

## Testing strategy

- Run a job longer than the lock expiry; assert only one worker runs it.
- Pause the owner past expiry; assert its late writes are rejected by fencing.

## Interview cross-questions

1. Why is a lock with an expiry not enough? (Answer: the expiry is a guess, and a slow owner can lose the lock while still working.)
2. What is a fencing token? (Answer: an increasing number that lets the protected resource reject writes from an older lock holder.)
3. Why release only by the owner? (Answer: otherwise a worker can release a lock someone else now holds.)
