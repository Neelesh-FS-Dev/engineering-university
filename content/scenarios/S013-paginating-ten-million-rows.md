---
id: S013
title: "An admin export pages through ten million rows and gets slower with every page"
difficulty: intermediate
module: indexing-query
scale_assumptions: "Hypothetical: 10 million audit log rows; the export page is 500 rows; users reach page 20,000 in the worst case; the current implementation uses OFFSET. Numbers are for this exercise."
status: drafted
---

## Problem

An export tool pages through the audit log with `LIMIT 500 OFFSET n`. Page 1 takes 10 ms; page 20,000 takes 40 seconds. Some pages also skip or repeat rows when new audit entries arrive during export.

## Constraints

- Every row must appear exactly once in a full export.
- The export must keep running while new rows are written.
- The API must stay simple for the front end.

## Naive approach

Increment the offset by 500 for each request.

## Why it fails

- `OFFSET` must read and discard all skipped rows, so the cost grows with the offset.
- New rows inserted before the offset shift every later page, causing skips and repeats.

## Possible solutions

1. **Keyset pagination.** Order by `(created_at, id)` and pass the last seen pair as a cursor: `WHERE (created_at, id) > ($1, $2) ORDER BY created_at, id LIMIT 500`. An index on `(created_at, id)` serves it directly.
2. **Snapshot export.** Export within a repeatable-read transaction, or export rows up to a fixed `created_at` bound captured at the start.
3. **Offline export.** Generate the file in a background job and let the user download it.

Use option 1 for the API and option 2 for consistency. Option 3 suits very large exports.

## Recommended architecture

- Cursor is opaque to the client: base64 of the last `(created_at, id)`.
- The export job captures an upper bound on `created_at` when it starts, so later rows are excluded.
- An index on `(created_at, id)`.

## Execution flow

1. First request has no cursor; returns 500 rows and the cursor for the last row.
2. Each later request seeks directly to the cursor position using the index.
3. The export ends when a page returns fewer than 500 rows.

## Trade-offs

- Keyset pagination cannot jump to an arbitrary page number. Most exports do not need that; a UI that does needs a different approach.
- Sorting by a non-unique column requires the tiebreaker `id` to keep the order total.

## Edge cases

- **Rows with the same `created_at`.** The `id` tiebreaker keeps them ordered and avoids skips.
- **Rows deleted between pages.** Keyset pagination does not repeat or skip the remaining rows.

## Failure recovery

- A failed export resumes from its last cursor, which the job stores.

## Testing strategy

- Load 200,000 rows, page through with both methods, and compare the total count and the page-20,000 latency. Keyset pagination should stay roughly flat as the offset grows; confirm that with the measurement.
- Insert rows during an export and assert no row is repeated or missed in the bounded export.

## Interview cross-questions

1. Why does OFFSET get slower? (Answer: the database must produce and discard every skipped row.)
2. Why add `id` to the cursor? (Answer: `created_at` alone is not unique, so pages could skip rows.)
3. When is OFFSET acceptable? (Answer: small, stable result sets where page numbers matter to the user.)
