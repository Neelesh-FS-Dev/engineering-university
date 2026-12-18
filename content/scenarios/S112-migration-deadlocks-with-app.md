---
id: S112
title: "A schema migration deadlocks with live traffic and the application starts returning errors"
difficulty: advanced
module: transactions-locking
scale_assumptions: "Hypothetical: a migration adds a foreign key to a busy table with 20 million rows; the application runs transactions that update two related tables in the opposite order. Numbers are for this exercise."
status: drafted
---

## Problem

A migration adding a foreign key takes locks on two tables. The application's transactions update the same two tables in the other order. A deadlock occurs, the database aborts one side, and errors spread to user requests.

## Constraints

- Migrations must not block traffic for long.
- Lock order must be consistent across application and migration.
- The change must be deployable without downtime.

## Naive approach

Run the migration during a low-traffic window.

## Why it fails

Traffic is never zero for a global product, and the deadlock happens whenever the two orders overlap, regardless of load. Timing reduces frequency, not the cause.

## Possible solutions

1. **Add the foreign key as `NOT VALID`**, which checks only new rows and takes a shorter lock, then validate it separately with `VALIDATE CONSTRAINT`, which takes a weaker lock. The [PostgreSQL ALTER TABLE documentation](https://www.postgresql.org/docs/16/sql-altertable.html) describes both steps.
2. **Consistent lock order** in the application, the same order the migration uses, so transactions cannot form a cycle ([Scenario S017](/scenarios/S017)).
3. **Set a lock timeout** for the migration, so it gives up instead of queuing behind long transactions and blocking everything behind it.

Use all three. The `NOT VALID` approach shortens the lock, the lock order removes the cycle, and the timeout prevents a migration from causing a pile-up.

## Recommended architecture

- Migration runs with a short `lock_timeout` and retries on failure.
- Application transactions follow a documented table order.
- Monitoring for deadlock counts during the migration.

## Execution flow

1. The migration adds the constraint as `NOT VALID`; new rows are checked immediately.
2. `VALIDATE CONSTRAINT` runs later with a weaker lock, while traffic continues.
3. Deadlock counts stay at baseline throughout.

## Trade-offs

- `NOT VALID` leaves old rows unchecked until validation completes; validate before relying on the constraint.
- Lock timeouts make the migration fail and retry, which needs a retry policy.

## Edge cases

- **Existing orphaned rows** will make validation fail; clean them up first.
- **Replicas** replay the migration; check replication lag while it runs.

## Failure recovery

- A failed validation leaves the `NOT VALID` constraint in place, which still protects new data.

## Testing strategy

- Run the migration against a copy under a concurrent load generator; assert no deadlocks and bounded lock waits.
- Assert the application's lock order matches the migration's order with a test that runs both orders concurrently.

## Interview cross-questions

1. Why does a deadlock happen during a migration? (Answer: the migration and the application lock the same tables in opposite orders.)
2. What does `NOT VALID` change? (Answer: it avoids scanning existing rows under the strong lock; new rows are still checked.)
3. Why set a lock timeout? (Answer: a waiting migration holds its place in the lock queue and blocks everything behind it.)
