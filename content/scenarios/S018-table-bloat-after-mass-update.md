---
id: S018
title: "A nightly backfill makes a 40 GB table grow to 90 GB and queries slow down"
difficulty: intermediate
module: databases
scale_assumptions: "Hypothetical: a 40 GB events table; a backfill updates every row in batches of one million, once per night; autovacuum runs with default settings; queries slow over a week. Numbers are for this exercise."
status: drafted
---

## Problem

A backfill job sets a new column on every row of a large table. The table doubled in size, and sequential scans slowed by half. The team asks whether to add disk, or to fix the job.

## Constraints

- The backfill must finish within the nightly window.
- Live reads and writes must not be blocked for long.
- The fix must not require downtime.

## Naive approach

Run `UPDATE events SET channel = 'web' WHERE channel IS NULL` in one statement each night.

## Why it fails

PostgreSQL keeps the old version of each updated row until VACUUM reclaims it (see [MVCC in Lesson L008](/learn/databases/sql-nosql-and-storage-internals)). Updating every row writes every row again, so the table holds two copies of everything until cleanup catches up. Default autovacuum may fall behind a large update.

## Possible solutions

1. **Batch the backfill** in small ranges by primary key, committing between batches, so VACUUM can reclaim space as it goes.
2. **Make the column nullable with a default for new rows only**, and backfill old rows only if queries need it. On PostgreSQL 11 and later, adding a column with a constant default does not rewrite the table.
3. **Run `VACUUM (ANALYZE)` after the job** and, if the space must be returned, `pg_repack` or a rewrite during a maintenance window.

Use option 1 for the job, option 2 when the value can be derived at read time, and option 3 to reclaim space.

## Recommended architecture

- Backfill by primary key ranges of 10,000 rows, each in its own transaction, with a short pause.
- Progress recorded so the job resumes after a failure.

## Execution flow

1. The job updates keys 1 to 10,000, commits, then continues.
2. Autovacuum reclaims dead tuples from completed ranges while the job runs.
3. At the end, `ANALYZE` refreshes statistics and the table's growth stops at a bounded level.

## Trade-offs

- Batching makes the job slower in wall-clock time, but keeps locks short and space reusable.
- Autovacuum tuning (scale factor and cost limits) can help a large table, at more background I/O.

## Edge cases

- **A long-running transaction** blocks VACUUM from reclaiming rows newer than its snapshot. Find it with `pg_stat_activity` before blaming the job.
- **Replication lag** grows during large batches; pause when lag exceeds a threshold.

## Failure recovery

- If the job fails mid-way, it resumes from the stored progress; each batch is idempotent because it updates only rows still null.

## Testing strategy

- On a copy, run the backfill and record table size before, during and after with `pg_total_relation_size`.
- Assert that the job resumes correctly after being killed between batches.

## Interview cross-questions

1. Why does an UPDATE grow the table? (Answer: a new row version is written; the old one stays until VACUUM removes it.)
2. Why commit between batches? (Answer: it releases locks and lets VACUUM reclaim dead rows as the job runs.)
3. When is a column default free? (Answer: on PostgreSQL 11 and later, a constant default is stored as metadata and does not rewrite existing rows.)
