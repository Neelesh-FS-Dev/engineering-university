---
id: S083
title: "A single long transaction makes every write to one table wait, and then time out"
difficulty: advanced
module: transactions-locking
scale_assumptions: "Hypothetical: an admin script opened a transaction, read a table, and stayed idle for 25 minutes; writes to the same table now wait on its lock; the application's lock timeout is 5 seconds. Numbers are for this exercise."
status: drafted
---

## Problem

Writes to one table begin failing with lock timeouts. The table's data is fine. An idle transaction started by an admin script holds a lock, and every writer queues behind it.

## Constraints

- The idle transaction must be ended without losing other work.
- Future idle transactions must not block production for long.
- The fix must be visible to operators.

## Naive approach

Restart the database.

## Why it fails

A restart ends every connection and transaction, including healthy ones. It also does not stop the next idle transaction.

## Possible solutions

1. **Find and end the blocking session.** Query `pg_stat_activity` for sessions in `idle in transaction` and the locks they hold, then terminate the specific backend with `pg_terminate_backend`.
2. **Set `idle_in_transaction_session_timeout`** so the server ends sessions that sit idle in a transaction beyond the limit.
3. **Set `lock_timeout` and `statement_timeout`** for application roles, so waiting fails fast and the application can report it.
4. **Restrict admin access** so scripts run under a role with those timeouts set.

Use option 1 now, options 2 and 3 as standing protection, and option 4 for process.

## Recommended architecture

- Application and admin roles with `idle_in_transaction_session_timeout` set, for example to a few minutes.
- Alerts on sessions idle in a transaction beyond a threshold.
- A runbook entry describing how to find blockers.

## Execution flow

1. Writes time out; the on-call queries `pg_stat_activity` and finds the idle session holding a lock on the table.
2. They confirm with the owner and terminate that backend.
3. Queued writes proceed; the timeout and alert protect the next incident.

## Trade-offs

- Timeouts can end legitimate long transactions; set them per role, not globally.
- Terminating a session rolls back its work; confirm with the owner first.

## Edge cases

- **A transaction holding a lock on a different table** can still block through foreign keys; the blocker query must follow the chain.
- **Connection pools** may hold the idle transaction on behalf of an application; check the pool's settings.

## Failure recovery

- Terminated sessions roll back; the owner must rerun their script safely, which means it must be idempotent or resumable.

## Testing strategy

- In a test database, open an idle transaction and assert the timeout ends it.
- Assert writes fail with a clear lock timeout error within the configured time.

## Interview cross-questions

1. Why is an idle transaction harmful? (Answer: it keeps its locks and holds back cleanup of old row versions.)
2. What does `pg_terminate_backend` do? (Answer: it ends that session and rolls back its open transaction.)
3. Why set timeouts per role? (Answer: some work, such as migrations, legitimately runs long.)
