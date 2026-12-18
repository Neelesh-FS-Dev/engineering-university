---
id: S051
title: "The API starts timing out because every database connection is waiting on a slow query"
difficulty: intermediate
module: databases
scale_assumptions: "Hypothetical: 12 API instances each with a pool of 20 connections, a database limit of 200 connections; one endpoint's query takes 2 seconds during a traffic spike. Numbers are for this exercise."
status: drafted
---

## Problem

During a spike, requests queue for a connection, then time out. The database itself is not overloaded; most connections are idle inside a transaction, held by requests waiting on one slow query. Adding instances makes the database refuse new connections.

## Constraints

- The database must stay under its connection limit.
- A slow endpoint must not starve the others.
- The fix must not hide the slow query.

## Naive approach

Increase the pool size on every instance.

## Why it fails

Each connection costs memory on the database server, and more connections mean more contention for the same locks. Twelve instances at 50 connections exceed 200 quickly. The slow query is still slow; the pool only delays the failure.

## Possible solutions

1. **Fix the slow query** and add the missing index ([Scenario S012](/scenarios/S012) shows the method).
2. **Bound the pool per instance** to fit the database limit with headroom, and set a checkout timeout so requests fail fast with a clear error.
3. **Put a pooler in front** of the database, such as PgBouncer in transaction mode, so many application connections share a few server connections.
4. **Separate pools** per endpoint class, so a slow reporting route cannot take every connection.

Use option 1 first, then 2 and 3 for the structure. Option 4 is worth it when one feature is much slower than the rest.

## Recommended architecture

- Pool sized to the database limit divided by instances, minus a reserve for migrations and admin tools.
- A pooler for transaction-level pooling where the application does not depend on session state.
- Statement timeout on the database so a runaway query cannot hold a connection forever.

## Execution flow

1. A spike arrives; the slow endpoint takes a connection per request.
2. The pool's checkout timeout fires after 2 seconds for excess requests, returning 503 quickly.
3. The statement timeout ends queries that exceed their budget, releasing connections.

## Trade-offs

- Transaction pooling breaks features that rely on session state such as prepared statements in some drivers, temporary tables and advisory locks held across requests.
- Fast failure shows errors to users during spikes; a queue with a short wait can smooth them.

## Edge cases

- **Long transactions** that span external calls hold connections; move external calls outside the transaction.
- **Migrations** need a connection outside the pool budget.

## Failure recovery

- A pooler restart drops client connections; clients must retry safely, which requires idempotent writes ([Scenario S014](/scenarios/S014)).

## Testing strategy

- Load test with a slow query injected; assert the database connection count never exceeds the budget.
- Assert the checkout timeout returns 503 with a Problem Details body.

## Interview cross-questions

1. Why does more connections not mean more throughput? (Answer: beyond the number of cores and disks, extra concurrency waits on the same resources.)
2. What does transaction pooling change? (Answer: a server connection is shared between clients between transactions, so session state does not persist.)
3. Why set a statement timeout? (Answer: it bounds how long one query can hold a connection.)
