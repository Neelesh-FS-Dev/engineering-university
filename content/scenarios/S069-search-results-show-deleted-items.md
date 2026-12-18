---
id: S069
title: "Deleted documents keep appearing in search results for hours after deletion"
difficulty: intermediate
module: databases
scale_assumptions: "Hypothetical: a document store with a search index updated asynchronously; the index refreshes every five minutes; deletions must hide content within 60 seconds for compliance. Numbers are for this exercise."
status: drafted
---

## Problem

A customer deletes a document containing sensitive data. The document disappears from the application but still appears in search, and clicking the result shows a not-found page. The compliance requirement is 60 seconds.

## Constraints

- Deleted content must not be returned after the deletion is confirmed.
- Search must stay fast and must not check the database for every hit.
- Index updates must stay asynchronous for throughput.

## Naive approach

Wait for the next index refresh.

## Why it fails

The refresh interval is five minutes, longer than the compliance window. The index holds a copy of the document, and nothing removes the copy until the batch runs.

## Possible solutions

1. **Delete from the index as part of the delete path**, synchronously or within seconds through a queue with priority.
2. **Filter at query time** by checking the returned IDs against a short-lived tombstone list, before results are shown.
3. **Shorten the refresh interval** for deletions specifically, if the engine supports per-operation refresh.

Use option 1 as the main path and option 2 as a guard for the gap. Option 3 depends on the search engine's features.

## Recommended architecture

- Deletion writes a tombstone and publishes a delete event.
- The indexer removes the document within seconds; the query path filters any hit whose tombstone exists.
- A nightly job removes index entries that point to deleted rows.

## Execution flow

1. The customer deletes the document; the tombstone is written with the deletion.
2. The search returns the document ID from the index; the query path finds the tombstone and drops it.
3. The indexer removes the entry; the tombstone expires after the compliance window.

## Trade-offs

- The tombstone check adds a lookup per result; a set in Redis keeps it cheap.
- Tombstones must be kept at least as long as the index can hold stale entries.

## Edge cases

- **A document restored** within the window must clear its tombstone, or it stays hidden.
- **Backups and snapshots** of the index keep deleted content; the retention policy must cover them.

## Failure recovery

- If the indexer is down, the tombstone filter keeps results correct; alert on indexer lag.

## Testing strategy

- Delete a document and assert it is absent from search results within 60 seconds, with the indexer paused for the gap case.
- Restore a document and assert it returns and its tombstone is cleared.

## Interview cross-questions

1. Why isn't a search index a source of truth? (Answer: it is a derived copy that lags the source.)
2. Why filter at query time too? (Answer: the index may lag, and the filter closes the gap without waiting for it.)
3. What must backups do? (Answer: follow the same deletion rules, usually through retention or crypto-shredding.)
