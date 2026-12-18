---
id: S012
title: "An order history query becomes slow after a release that added a filter"
difficulty: intermediate
module: indexing-query
scale_assumptions: "Hypothetical: 80 million order rows; the order history page runs about 2,000 times per minute; the release added a filter on status; p95 went from 40 ms to 6 seconds. Numbers are for this exercise."
status: drafted
---

## Problem

After a release, the order history page slows from tens of milliseconds to several seconds. No code path that calls the query changed its arguments in a way anyone expected.

## Constraints

- Fix within the same day, without a long database outage.
- Do not change the page's behaviour.

## Naive approach

Add more database capacity and wait for the slowness to ease.

## Why it fails

Capacity hides the cost temporarily but the query still reads millions of rows per call. The bill and the tail latency grow with the table.

## Possible solutions

1. **Find the plan change.** Compare `EXPLAIN (ANALYZE, BUFFERS)` for the old and new query. The new filter probably removed the use of a composite index on `(customer_id, created_at)`.
2. **Add an index that matches the new access path**, such as `(customer_id, status, created_at)`, built with `CREATE INDEX CONCURRENTLY`.
3. **Check statistics.** If the status column is skewed, run `ANALYZE` and consider the planner's estimates ([planner statistics](https://www.postgresql.org/docs/16/planner-stats.html)).

## Recommended architecture

The query keeps keyset pagination on `(created_at, id)` for the page itself, and the composite index serves both the customer filter and the ordering.

## Execution flow

1. Identify the slow statement in `pg_stat_statements`.
2. Capture the plan; confirm a sequential scan or a bitmap scan over the whole customer range.
3. Build the index concurrently; verify the plan uses it.
4. Watch p95 and the buffer reads fall.

## Trade-offs

- Each index adds write cost and storage. Remove the old index only after confirming no query needs it.
- A status-specific partial index is smaller but serves only that status.

## Edge cases

- **Index build fails partway** and leaves an invalid index. Check `pg_index.indisvalid` and drop it before retrying.
- **Customers with very large histories** may still be slow for page 500; keyset pagination avoids that.

## Failure recovery

- Roll back the release if the index cannot be built quickly, since the old code path used the old index.

## Testing strategy

- Add a test with `EXPLAIN` output checked for an index scan on a seeded table of several hundred thousand rows.
- Compare results between old and new queries for random customers.

## Interview cross-questions

1. Why did the filter change the plan? (Answer: the planner can no longer use the ordered index for both the filter and the sort.)
2. Why `CONCURRENTLY`? (Answer: a normal index build locks writes for the duration.)
3. How do you find the slow query without guessing? (Answer: `pg_stat_statements` ranks statements by total and mean time.)
