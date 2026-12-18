---
id: S048
title: "A nightly billing job runs twice because the scheduler restarted during a run"
difficulty: intermediate
module: transactions-locking
scale_assumptions: "Hypothetical: a nightly job that charges 400,000 subscriptions; the scheduler runs on two instances for availability; a restart during the job starts a second run. Numbers are for this exercise."
status: drafted
---

## Problem

The scheduler failed over during the billing run and started the job again on another instance. About 6,000 subscriptions were charged twice before the duplicate run was noticed.

## Constraints

- A subscription must be charged once per billing period.
- The job must be restartable after a crash.
- Two instances may run the scheduler at once.

## Naive approach

Run the job at 02:00 on every scheduler instance.

## Why it fails

Schedulers that fail over can start a job that is still running on the other side of a partition, or can retry a job whose first run is still active. The job itself has no record of which subscriptions it already charged.

## Possible solutions

1. **Leader election** so only one instance runs the scheduler at a time, using a lease in the database or a lock service.
2. **Idempotent charges** keyed by subscription and billing period, so a second run cannot charge again ([Scenario S014](/scenarios/S014) applies the same idea).
3. **Per-item state** recorded in the database, so a restarted job skips items it finished.

Use all three. Leadership prevents most duplicates, idempotent charges make any remaining duplicate harmless, and per-item state makes restarts fast.

## Recommended architecture

- Job lease row with an expiry renewed by the running instance.
- Charge record with a unique key on subscription and period, written in the same transaction as the charge intent.
- Progress checkpoints every thousand subscriptions.

## Execution flow

1. Instance A acquires the lease and starts; it records each charge intent with a unique key.
2. Instance A crashes. Its lease expires; instance B acquires the lease and resumes from the last checkpoint.
3. Any subscription already charged is skipped by the unique key.

## Trade-offs

- Leases need clock agreement; use a database-side expiry check rather than local clocks.
- Per-item records add writes for 400,000 subscriptions, which is acceptable for a nightly job.

## Edge cases

- **Lease renewal fails** while the job runs; the job must stop before the lease can be taken by another instance.
- **The payment provider accepted a charge** but the intent was not recorded; use the provider's idempotency key.

## Failure recovery

- Duplicate charges found afterwards are refunded through the reconciliation process in [Scenario S043](/scenarios/S043).

## Testing strategy

- Start two runners at once; assert one holds the lease and charges each subscription once.
- Kill the leader mid-run; assert the second run completes with no duplicate charges.

## Interview cross-questions

1. Why is a scheduler on every instance dangerous? (Answer: each instance runs the job at the scheduled time.)
2. Why use a database expiry for the lease? (Answer: local clocks on different machines can disagree.)
3. Why does idempotency matter if you already have leadership? (Answer: leadership can fail during a partition; idempotency covers that case.)
