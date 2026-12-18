---
id: S163
title: "Deleting one customer takes forty seconds because the foreign key on the orders table has no index"
difficulty: intermediate
module: indexing-query
scale_assumptions: "Hypothetical: a customers table with 2 million rows; an orders table with 60 million rows referencing customers; deleting a customer requires checking orders for the foreign key; no index exists on orders.customer_id. Numbers are for this exercise."
status: drafted
---

## Problem

Deleting a customer, or any cascading change to customers, takes tens of seconds and holds locks while it runs. Support tools time out when they delete accounts.

## Constraints

- Deletes must complete quickly.
- Referential integrity must hold.
- The fix must not lock the orders table for long.

## Naive approach

Delete the customer and let the constraint handle the rest.

## Why it fails

To check the foreign key, the database must find referencing rows in orders. Without an index on the referencing column, it scans the whole table for each delete.

## Possible solutions

1. **Index the referencing column** with `CREATE INDEX CONCURRENTLY` on `orders(customer_id)`, so the check is a lookup.
2. **Batch deletes** for large cascades, so each transaction is small ([Scenario S018](/scenarios/S018)).
3. **Review the cascade rule** so the database deletes the right rows, not everything by default.

Use option 1 as the fix. Option 2 is for bulk cleanup. Option 3 is a correctness review.

## Recommended architecture

- Every foreign key has an index on its referencing column, checked in migration review.
- Account deletion uses a background job that deletes in batches with a status record.
- Deletes return quickly with an accepted status.

## Execution flow

1. The index is built concurrently on the orders table.
2. Deleting a customer now finds referencing rows by index lookup.
3. The batch job handles accounts with very large histories.

## Trade-offs

- Each index adds write cost to orders.
- Background deletion needs a status view for support.

## Edge cases

- **Composite foreign keys** need an index whose leading columns match the key.
- **Cascades across several tables** each need the same check.

## Failure recovery

- An invalid index from a failed concurrent build is dropped and rebuilt.

## Testing strategy

- Run the delete with `EXPLAIN` before and after the index; assert an index lookup replaces the scan.
- Assert the migration check fails when a new foreign key has no index.

## Interview cross-questions

1. Why does the database scan on delete? (Answer: it must find referencing rows to enforce the constraint.)
2. Why index the referencing column? (Answer: it makes that lookup a seek rather than a scan.)
3. Why use a background job for large deletes? (Answer: a single transaction holds locks and grows the log for the whole cascade.)
