---
id: S017
title: "Money transfers between two accounts deadlock under load"
difficulty: intermediate
module: transactions-locking
scale_assumptions: "Hypothetical: 500 transfers per second across 100,000 accounts; a small set of merchant accounts receives many transfers; deadlocks appear as 40P01 errors at about 20 per minute. Numbers are for this exercise."
status: drafted
---

## Problem

Transfers A to B and B to A, running at the same time, sometimes deadlock. PostgreSQL aborts one with `40P01 deadlock detected`. The error rate rises during peak trading.

## Constraints

- Every transfer must either fully apply or fully fail.
- Retries must not apply a transfer twice.
- Throughput for unrelated accounts must be unaffected.

## Naive approach

Debit the source account, then credit the destination, in that order, in one transaction.

## Why it fails

Transaction 1 locks A then waits for B; transaction 2 locks B then waits for A. Neither can proceed. The database detects the cycle and aborts one.

## Possible solutions

1. **Consistent lock order.** Always lock the account with the lower ID first, regardless of direction. Two transactions over the same pair then lock in the same order and cannot form a cycle.
2. **Retry on 40P01** with a short randomised delay, bounded in attempts. This recovers from deadlocks but does not prevent them.
3. **Single-statement transfer** that updates both rows in one statement, if the database and the schema allow it.

Use option 1 to prevent deadlocks and option 2 as a safety net for other deadlock sources.

## Recommended architecture

```sql
select id from accounts where id in ($1, $2) order by id for update;
update accounts set balance = balance - $3 where id = $1;
update accounts set balance = balance + $3 where id = $2;
```

The `order by id` in the lock step gives the consistent order.

## Execution flow

1. Transfer A to B locks accounts in ID order, say 17 then 42.
2. Transfer B to A also locks 17 then 42, so it waits for the first to finish instead of holding 42 and asking for 17.
3. Both complete without an abort.

## Trade-offs

- Locking both rows first holds the locks for the whole transaction, which is the price of atomicity.
- Hot merchant accounts still serialise their transfers. Handle them with a queue or a split ledger if throughput requires it.

## Edge cases

- **Same account on both sides.** Reject before locking.
- **Retries after 40P01** must be inside the same idempotency boundary as the original request.

## Failure recovery

- Log the deadlock details from the server log and check which statements were involved; a new deadlock source usually means a new code path that locks in a different order.

## Testing strategy

- Run transfers in both directions between the same pair 1,000 times concurrently; assert zero 40P01 errors and a conserved total balance.
- Assert that the total balance across accounts is unchanged after the run.

## Interview cross-questions

1. What is the condition for a deadlock? (Answer: a cycle of transactions, each waiting for a lock held by the next.)
2. Why does ordering by ID help? (Answer: it removes the cycle, since every transaction asks for locks in the same global order.)
3. Why keep the retry anyway? (Answer: other code paths may lock in a different order, and the database must still recover.)
