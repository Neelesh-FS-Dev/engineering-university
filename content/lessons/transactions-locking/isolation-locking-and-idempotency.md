---
id: L010
slug: isolation-locking-and-idempotency
module: transactions-locking
order: 1
day: 10
title: "Transactions, isolation levels, locking and idempotency"
summary: "Which anomalies each isolation level allows, how a lost update happens even inside a transaction, how row locks, atomic statements and SERIALIZABLE isolation prevent it, and how idempotency keys make retries safe."
difficulty: advanced
prerequisites: [L008]
tags: [transactions, isolation, locking, concurrency, postgresql, idempotency, serializable]
related: [L008, L009, L014]
status: drafted
quiz:
  - question: "Under PostgreSQL's default READ COMMITTED isolation, two transactions each read a balance of 50, subtract an amount in application code, and write back. What is the likely result?"
    options:
      - "Both updates are applied in full."
      - "One update can overwrite the other, a lost update, because each transaction's read is not locked."
      - "The second transaction fails automatically with a deadlock error."
      - "The database rejects the write because the value changed."
    answer: 1
    explanation: "READ COMMITTED does not stop a read-modify-write cycle from interleaving. Each write uses the value its transaction read earlier, so one change disappears. Fix it with FOR UPDATE, an atomic UPDATE, or SERIALIZABLE isolation."
  - question: "What does SELECT ... FOR UPDATE change compared with a plain SELECT?"
    options:
      - "It returns the rows faster from cache."
      - "It locks the selected rows until the transaction ends, so other transactions that try to lock or update them wait."
      - "It copies the table for the transaction."
      - "It disables transactions."
    answer: 1
    explanation: "FOR UPDATE takes a row lock. A second transaction that tries FOR UPDATE, UPDATE or DELETE on the same row waits until the first commits or rolls back."
  - question: "Why is retrying an HTTP request that charges a card unsafe without an idempotency key?"
    options:
      - "HTTP does not allow retries."
      - "The first request may have succeeded before the response was lost, so a retry can charge the customer twice."
      - "Cards cannot be charged more than once per day."
      - "Retries always use a different IP address."
    answer: 1
    explanation: "A timeout does not tell the client whether the server acted. A stable idempotency key lets the server recognise the retry and return the original result."
interview:
  - question: "Which anomalies does each standard isolation level allow?"
    level: intermediate
    answer: "The SQL standard defines four levels. READ UNCOMMITTED permits dirty reads, where you see another transaction's uncommitted data. READ COMMITTED prevents dirty reads but allows non-repeatable reads and phantoms: the same query can return different rows within one transaction. REPEATABLE READ prevents non-repeatable reads and, in PostgreSQL, also phantoms, through a stable snapshot; it still allows write skew and some lost-update patterns that depend on reads. SERIALIZABLE prevents all anomalies by making the result equal to some serial order of the transactions, at the cost of aborts and retries. PostgreSQL implements READ UNCOMMITTED as READ COMMITTED. Write skew is the anomaly that catches teams out, because both transactions read a consistent snapshot and their writes touch different rows, so neither conflicts with the other at the row level."
    signal_source: author
    follow_ups:
      - "What is write skew? Give an example."
      - "Why must an application retry a SERIALIZABLE transaction that fails with 40001?"
  - question: "How do you prevent a double booking of the last seat, and which approach would you pick?"
    level: advanced
    answer: "Three approaches. A conditional atomic update (UPDATE seats SET status = 'held' WHERE id = $1 AND status = 'free' RETURNING id) is simplest and correct for a single row, because the database evaluates the condition on the current version. SELECT ... FOR UPDATE inside a transaction serialises competing transactions on that row and suits multi-step checks. A unique constraint on (event_id, seat_no) for confirmed bookings is a last line of defence. Pick the atomic update for simple reservations, and add the unique constraint in every case, since it holds even if application code has a bug."
    signal_source: author
    follow_ups:
      - "How does the answer change if a reservation spans several seats that must be booked together?"
      - "Why are deadlocks possible with multi-row locks, and how do you avoid them?"
  - question: "Design an idempotent payment endpoint."
    level: senior
    answer: "The client sends an Idempotency-Key header that it generates once per logical operation and reuses on every retry. The server stores the key with the request fingerprint (method, path, and a hash of the body) and the eventual response, inside the same transaction as the business write. A repeated key with the same fingerprint returns the stored response, without repeating the side effect. A repeated key with a different fingerprint returns an error, because the client reused a key for a different request. Keys expire after a retention window longer than the client retry window. Concurrent duplicates are handled by a unique constraint on the key: the second insert blocks, then fails and reads the stored result."
    signal_source: author
    follow_ups:
      - "What happens if the server crashes after charging the card but before storing the response?"
      - "Where should the idempotency record live relative to the payment provider's own idempotency?"
references:
  - title: "Transaction Isolation"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/transaction-iso.html
    type: official-docs
    difficulty: advanced
    why: "The exact rules for READ COMMITTED, REPEATABLE READ and SERIALIZABLE in PostgreSQL."
  - title: "Explicit Locking"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/explicit-locking.html
    type: official-docs
    difficulty: advanced
    why: "Row-level lock modes, FOR UPDATE and SKIP LOCKED, and deadlock behaviour."
  - title: "PostgreSQL Error Codes"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/errcodes-appendix.html
    type: official-docs
    difficulty: intermediate
    why: "The SQLSTATE values 40001 and 40P01 that the retry logic depends on."
  - title: "Concurrency Control (MVCC)"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/mvcc.html
    type: official-docs
    difficulty: advanced
    why: "Snapshots and how each isolation level uses them."
  - title: "pg_locks"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/view-pg-locks.html
    type: official-docs
    difficulty: intermediate
    why: "The view used to see which sessions hold and wait for locks."
  - title: "Designing Data-Intensive Applications"
    source: Martin Kleppmann (O'Reilly)
    url: https://dataintensive.net/
    type: book
    difficulty: advanced
    why: "The clearest treatment of isolation anomalies, write skew and their fixes."
---

## What is it

A transaction is a group of database operations that succeeds or fails as one unit. The database guarantees atomicity (all or nothing), consistency (constraints hold before and after), isolation (concurrent transactions do not see each other's partial work in the forbidden ways) and durability (committed work survives a crash). Those four properties are the ACID guarantees. Isolation is the hard one: it is a dial, not a switch, and every setting trades correctness against concurrency.

Idempotency is a related property of operations rather than of databases. An operation is idempotent if performing it several times has the same effect as performing it once. Distributed systems need idempotency because networks lose responses, and a client that does not know whether a request succeeded must be able to ask again safely.

## Why does it exist

Two users withdrawing money from the same account at the same moment is a normal event, not an edge case. Without isolation, concurrent transactions would interleave, and the final state would depend on timing in ways that break invariants: balances that go negative, seats sold twice, and stock that never reaches zero. Isolation levels let the application choose how much interleaving to permit, and locks and constraints enforce the rules that matter most.

## Prerequisites

- You should understand MVCC and snapshots from [Lesson L008](/learn/databases/sql-nosql-and-storage-internals).
- You should be able to read a query plan and know that statements can wait on each other, from [Lesson L009](/learn/indexing-query/b-tree-indexes-and-query-plans).
- You should know what a race condition is, from [Lesson L002](/learn/js-ts-internals/event-loop-and-async-execution) and [Lesson L004](/learn/java-jvm/jvm-memory-model-and-concurrency).

## How it works internally

**Anomalies.** The standard names of the bad outcomes are:

- **Dirty read.** Reading data another transaction has written but not committed.
- **Non-repeatable read.** Reading the same row twice and getting different values, because another transaction committed a change in between.
- **Phantom read.** Running the same query twice and getting different sets of rows, because another transaction inserted or deleted matching rows.
- **Lost update.** Two transactions read a value, each computes a new value, and the later write overwrites the earlier one.
- **Write skew.** Two transactions read overlapping data, each checks a condition that holds, and each writes to a different row, so together they break an invariant that neither broke alone.

**Isolation levels in PostgreSQL.** READ COMMITTED (the default) gives each statement a fresh snapshot. It prevents dirty reads, but allows non-repeatable reads, phantoms, lost updates on read-then-write code, and write skew. REPEATABLE READ takes one snapshot for the whole transaction, which prevents non-repeatable reads and phantoms. In PostgreSQL it also aborts a transaction that tries to update a row that a concurrent transaction has already changed (SQLSTATE 40001), so the classic lost update is prevented. It still allows write skew, because the two transactions update different rows. SERIALIZABLE uses predicate tracking (serializable snapshot isolation) to abort a transaction when the outcome could not come from some serial order of the transactions. The [PostgreSQL transaction isolation documentation](https://www.postgresql.org/docs/16/transaction-iso.html) gives the exact rules.

**Row locks.** `SELECT ... FOR UPDATE` locks the selected rows until the transaction ends. A second transaction that attempts to lock, update or delete the same row waits. `FOR SHARE` allows concurrent readers but blocks writers. `SKIP LOCKED` lets a worker skip rows another worker holds, which is the usual basis of a job queue.

**Deadlocks.** Two transactions that each hold a lock the other needs will wait forever. PostgreSQL detects the cycle, aborts one transaction with SQLSTATE 40P01, and reports a deadlock. Acquiring locks in a consistent order prevents the cycle.

**Serialisation failures.** Under SERIALIZABLE, PostgreSQL can abort a transaction with SQLSTATE 40001 (`could not serialize access`). The application must retry the whole transaction, not just the failed statement.

**Idempotency records.** An idempotency key is a client-generated identifier for one logical operation. The server stores the key with the response inside the same transaction as the business change. A unique constraint on the key makes concurrent duplicates block and then fail cleanly.

## Step-by-step execution flow

These steps were executed on a local PostgreSQL 16 instance. Two sessions run with a one-second pause inside the first transaction, so the interleaving is deterministic in practice.

The account starts at 50.00. Session A reads the balance for an application-side calculation of 50 minus 10. Session B, 0.3 seconds later, debits 20 with a single statement. Session A then writes its computed 40.00.

| Approach | Final balance | Expected | Result |
|---|---|---|---|
| Read in application, write back (READ COMMITTED) | 40.00 | 20.00 | Lost update |
| `SELECT ... FOR UPDATE`, then compute and write | 20.00 | 20.00 | Correct; B waits for A's commit |
| Single `UPDATE ... SET balance = balance - 10 WHERE balance >= 10` | 20.00 | 20.00 | Correct; the database serialises the row |

For write skew, the invariant is "at least one doctor stays on call", with two doctors on call at the start. Each transaction reads the count (2), then takes one doctor off call.

| Isolation level | Doctors on call at the end | Result |
|---|---|---|
| REPEATABLE READ | 0 | Invariant broken (write skew) |
| SERIALIZABLE | 1 | One transaction failed with SQLSTATE 40001 and must retry |

## Architecture

```mermaid
sequenceDiagram
  participant A as Transaction A
  participant DB as PostgreSQL row lock
  participant B as Transaction B
  A->>DB: SELECT balance FOR UPDATE (lock row 2)
  DB-->>A: 50.00
  B->>DB: UPDATE balance = balance - 20 (waits)
  A->>DB: UPDATE balance = 40.00, COMMIT (releases lock)
  DB-->>B: lock granted, re-check row
  B->>DB: UPDATE balance = 20.00, COMMIT
```

With the lock, B's update applies to the version A committed. The final balance includes both debits.

## Real-world analogy

A shared whiteboard in an office. Without a rule, two people copy the number on the board, compute new numbers, and write them back in turn: the second write erases the first person's arithmetic. A row lock is a marker that says "I am editing this number; wait for me". An atomic update is a clerk who only accepts "subtract 20 from whatever the number is now". SERIALIZABLE is an office rule that, if two people's work could not have happened in a single order, one of them is asked to start again.

## Practical example

The atomic form is the simplest correct approach for a single row. It needs no explicit transaction and no lock management:

```sql
update accounts
   set balance = balance - 10
 where id = 2
   and balance >= 10
returning balance;
-- zero rows returned: insufficient funds or no such account
```

When the business rule spans several statements, use an explicit transaction with `FOR UPDATE`:

```sql
begin;
select balance from accounts where id = 2 for update;   -- lock the row
-- application checks the rule and computes the new value
update accounts set balance = 40 where id = 2;
commit;
```

## Production-level code examples

A transaction wrapper that retries serialisation failures and deadlocks, and sets a timeout so that a stuck lock cannot hold a connection forever. This sketch uses a generic `pool` with `connect` and `query` methods, such as the `pg` package provides. It is not run by the project's test suite, but every SQL statement it issues was run in the lab database.

```ts
const RETRYABLE = new Set(['40001', '40P01']); // serialization_failure, deadlock_detected

export async function withTransaction<T>(
  pool: Pool,
  fn: (tx: Tx) => Promise<T>,
  { attempts = 3, isolation = 'SERIALIZABLE' as const } = {},
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const client = await pool.connect();
    try {
      await client.query(`BEGIN ISOLATION LEVEL ${isolation}`);
      await client.query("SET LOCAL statement_timeout = '5s'");   // a stuck lock cannot hold the connection
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      const code = (err as { code?: string }).code;
      if (code && RETRYABLE.has(code) && attempt < attempts) {
        await new Promise((r) => setTimeout(r, 20 * attempt * (1 + Math.random()))); // jittered backoff
        continue;
      }
      throw err;
    } finally {
      client.release();
    }
  }
}
```

The function retries only errors that a retry can fix. It does not retry constraint violations or application errors. The jitter spreads out retries that would otherwise collide again.

Idempotent write, with the key and the business change in one transaction:

```ts
export async function createPayment(tx: Tx, key: string, fingerprint: string, body: PaymentInput) {
  // Claim the key first. ON CONFLICT DO NOTHING makes a concurrent duplicate wait for this
  // transaction to commit, then return no row instead of failing with a unique violation.
  const claimed = await tx.query(
    'INSERT INTO idempotency_keys (key, fingerprint) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING RETURNING key',
    [key, fingerprint],
  );
  if (claimed.rowCount === 0) {
    const row = await tx.query('SELECT fingerprint, response FROM idempotency_keys WHERE key = $1', [key]);
    const stored = row.rows[0];
    if (!stored) throw new Error('idempotency key vanished between insert and read');
    if (stored.fingerprint !== fingerprint) throw new Conflict('Idempotency-Key reused with a different request');
    return stored.response; // replay: no second side effect
  }
  const payment = await tx.query(
    'INSERT INTO payments (amount_cents, account_id) VALUES ($1, $2) RETURNING id',
    [body.amountCents, body.accountId],
  );
  const response = { paymentId: payment.rows[0].id };
  await tx.query('UPDATE idempotency_keys SET response = $2 WHERE key = $1', [key, response]);
  return response;
}
```

The insert on the key is the lock: a concurrent duplicate waits on the unique index until the first transaction commits, then sees the stored response. `SELECT ... FOR UPDATE` would not help here, because it locks nothing when the key row does not exist yet. The external provider call, which Lesson L013 handles with an outbox, is deliberately absent: calling a network service inside a database transaction holds locks during the call.

## Trade-offs

- **READ COMMITTED versus SERIALIZABLE.** The default is faster and needs no retry logic, but every read-then-write rule must be enforced with a lock or an atomic statement. SERIALIZABLE protects every rule automatically, but it aborts more transactions under contention and every caller must retry.
- **Pessimistic versus optimistic locking.** `FOR UPDATE` blocks other writers while the transaction is open. A version column with a conditional update (`WHERE version = $2`) detects conflicts without blocking, and the loser retries. Optimistic locking suits low contention; pessimistic suits hot rows.
- **Row locks versus table locks.** Row locks allow parallel work on different rows. Table-level locks (for example during some schema changes) block everything, so schedule them carefully.
- **Long transactions versus short ones.** A transaction that holds locks while calling another service or waiting for a user reduces concurrency for everyone on those rows.

## Performance implications

- Lock waits are invisible in average latency graphs until contention is high. Watch `pg_locks` and `pg_stat_activity` for `wait_event_type = 'Lock'`.
- A hot row (a counter, a popular product) serialises every writer. Split the counter into many rows and sum them on read, or batch the writes.
- SERIALIZABLE tracks predicates in memory. Heavy use over large scans costs memory and can cause more aborts than the workload needs.
- Deadlock detection runs after a timeout (`deadlock_timeout`, one second by default). A deadlock therefore costs at least that long before it is broken.

## Security considerations

- Idempotency keys are not secrets, but they should be unguessable and scoped to the authenticated user. A key reused across users must not return another user's response: include the user in the key record.
- Retries amplify attacks. A replayed request with a stolen key returns the stored response; keep the retention window short and tie keys to the authenticated session where possible.
- Lock timeouts protect availability. An attacker who holds locks by opening transactions can starve other users, so limit idle transactions and connection counts.

## Scalability considerations

- Shard by the entity that transactions touch. A transaction that touches one account on one shard is cheap; a transaction across shards needs a distributed protocol (Lesson L027).
- Keep the set of rows locked by any one transaction small and the set of hot rows known. Use the same lock order everywhere.
- Idempotency records grow with traffic. Partition them by time and expire them after the retention window.

## Common mistakes

- **Read, compute, write without a lock or condition.** This is the lost update in the table above.
- **Assuming REPEATABLE READ prevents all races.** It does not prevent write skew.
- **Catching every error and retrying.** Retrying a constraint violation repeats the same failure, and retrying a non-idempotent external call duplicates it.
- **Calling an external API inside a transaction.** The lock is held for the whole call, and a rollback cannot undo the external effect.
- **Locking rows in different orders in different code paths.** This is the most common cause of deadlocks.
- **Using SERIALIZABLE without a retry loop.** Users see random failures.

## Edge cases and failure scenarios

- **Crash after the external charge, before the commit.** The payment succeeded at the provider, but the local record is missing. The idempotency key and a reconciliation job against the provider's records close the gap.
- **Two concurrent requests with the same key.** One claims the key row; the other waits on the unique index, then reads the committed response. Both return the same result.
- **Key reused with a different body.** The fingerprint check returns a conflict instead of executing a different operation.
- **Lock timeout during a retry.** The retry also times out. Surface a retryable error to the caller with a delay hint, not a generic 500.
- **Deadlock between two multi-row updates.** Sort the rows by primary key before locking them, so both transactions take locks in the same order.

## Debugging and troubleshooting

1. **See who blocks whom.** `select pid, pg_blocking_pids(pid) as blockers, wait_event_type, query from pg_stat_activity where wait_event_type = 'Lock';` lists waiting sessions and their blockers.
2. **Find the long holder.** Sort `pg_stat_activity` by `xact_start`. The oldest transaction is the usual culprit.
3. **Read the deadlock report.** PostgreSQL writes the processes and the lock cycle to the server log. Reproduce with two sessions that lock rows in opposite orders.
4. **Count retries.** Log SQLSTATE 40001 and 40P01 separately. A rising rate of 40001 means contention is higher than the isolation level expects.
5. **Reproduce interleavings.** Use `\! sleep` in psql scripts, as in this lesson, to force a particular order and confirm the fix.

## Best practices

- Enforce invariants with constraints and atomic statements first. Reach for locks when the rule spans several statements.
- Keep transactions short. Do no network calls inside them.
- Lock rows in a consistent order, usually ascending primary key.
- Retry only the errors a retry can fix, with a limit and jittered backoff.
- Put an idempotency key on every operation a client may retry, and store the response in the same transaction.
- Set `statement_timeout` and `idle_in_transaction_session_timeout`.

## Frequently asked questions

**Is SERIALIZABLE slow?** It is slower under contention because of aborts and retries. For low-contention workloads the overhead is small. Measure with your real load.

**Does a unique constraint replace locking?** It prevents duplicates of the constrained value, and it is an excellent last line of defence. It does not enforce rules that involve several rows, such as "at least one doctor on call".

**Do I need idempotency keys if I have transactions?** Yes. Transactions protect the database from concurrent interleaving. They do not tell the server that a client's retry is the same request as the first one.

**What is an optimistic lock?** A version or timestamp column checked in the `WHERE` clause of the update. A conflicting update affects zero rows, and the caller reloads and retries.

## Interview questions

**Q: Which anomalies does each standard isolation level allow?**
READ UNCOMMITTED allows dirty reads (PostgreSQL treats it as READ COMMITTED). READ COMMITTED allows non-repeatable reads, phantoms and lost updates. REPEATABLE READ prevents non-repeatable reads and phantoms (and in PostgreSQL aborts the later writer of a concurrently changed row) but still allows write skew. SERIALIZABLE prevents all of these, at the cost of aborts that the application must retry.

**Q: How do you prevent a double booking of the last seat?**
Use a conditional atomic update for the simple case, `SELECT ... FOR UPDATE` for multi-step checks, and a unique constraint on the confirmed booking as the last line of defence. The constraint holds even if application code has a bug.

**Q: Design an idempotent payment endpoint.**
Require a client-generated `Idempotency-Key`, store it with a fingerprint of the request and the response in the same transaction as the business write, and replay the stored response on repeats. Reject a reused key with a different body. Concurrent duplicates wait on the unique key, then read the committed result.

## Practical assignment

1. Reproduce the lost update from this lesson in a local PostgreSQL database. Then fix it with `FOR UPDATE`, and again with an atomic update. Record the final balance in each case.
2. Reproduce write skew with two transactions under REPEATABLE READ, then under SERIALIZABLE. Add the retry loop from the production example and confirm the invariant holds.
3. Write two transactions that lock rows 1 and 2 in opposite orders. Observe the deadlock error, then fix it by sorting the locks, and record the difference.
4. Implement the idempotent payment function in an application you control. Send the same request twice concurrently and confirm exactly one payment row exists.

## Revision notes

- ACID: atomicity, consistency, isolation, durability. Isolation is a dial.
- Anomalies: dirty read, non-repeatable read, phantom, lost update, write skew.
- PostgreSQL: READ COMMITTED (default), REPEATABLE READ (one snapshot), SERIALIZABLE (aborts with 40001).
- `FOR UPDATE` locks rows until commit; `SKIP LOCKED` suits job queues.
- Lost updates: fix with an atomic statement, `FOR UPDATE`, a version check, or SERIALIZABLE with retries.
- Deadlocks: take locks in a consistent order.
- Idempotency: client key, stored response, same transaction, unique constraint.
- Never call external services inside a transaction.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
