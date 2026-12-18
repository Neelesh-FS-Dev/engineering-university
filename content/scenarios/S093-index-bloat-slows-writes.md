---
id: S093
title: "Inserts slow down over months, and an index is half empty because of old deletions"
difficulty: advanced
module: indexing-query
scale_assumptions: "Hypothetical: a table of 200 million rows where 5 million rows are deleted and re-inserted daily; an index on a random UUID column; inserts are random across the index. Numbers are for this exercise."
status: drafted
---

## Problem

Insert latency has crept up over several months. The table size is stable, but the index is much larger than the live data needs, and random insertion keeps touching many pages.

## Constraints

- Inserts must stay fast under the current write rate.
- Reindexing must not block writes for long.
- The fix should address the cause, not only the symptom.

## Naive approach

Add more memory for the cache.

## Why it fails

More memory helps only while the index fits. The index keeps growing with dead entries, and random inserts still scatter across pages.

## Possible solutions

1. **Rebuild the index concurrently** (`REINDEX INDEX CONCURRENTLY` on PostgreSQL 12 and later) to drop dead space without a long lock.
2. **Change the key** to a value that inserts in order, such as a time-ordered identifier, so new entries append to the same region.
3. **Autovacuum tuning** for this table, so dead tuples are cleaned more often.

Use option 1 to recover now, option 3 to stop recurrence of the dead-space growth, and option 2 for the design. Option 2 changes the schema and needs a migration plan.

## Recommended architecture

- A time-ordered identifier for new rows, with the UUID kept for external references if needed.
- Autovacuum settings for the high-churn table.
- Monitoring of index size against live tuple count.

## Execution flow

1. The concurrent rebuild runs in a quiet window, dropping dead entries.
2. Autovacuum runs more often on the table after its settings change.
3. New keys append near the end of the index, reducing the pages touched per insert.

## Trade-offs

- Time-ordered keys can reveal creation order; that matters for some identifiers.
- Concurrent rebuilds use more I/O and can fail, leaving an invalid index.

## Edge cases

- **Long transactions** prevent cleanup of dead tuples; check for them first ([Scenario S083](/scenarios/S083)).
- **Replicas** lag during heavy rebuilds; check replication delay.

## Failure recovery

- A failed concurrent rebuild leaves an invalid index; drop it and retry.

## Testing strategy

- Measure index size and insert latency before and after the rebuild on a copy.
- Benchmark inserts with random keys against time-ordered keys at the expected rate.

## Interview cross-questions

1. Why do random keys slow inserts? (Answer: each insert touches a random leaf page, so the working set is large and pages split more often.)
2. Why does an index stay large after deletes? (Answer: deleted entries leave free space that is reused slowly or not at all, until the index is rebuilt.)
3. What does a concurrent rebuild avoid? (Answer: a long lock that blocks writes.)
