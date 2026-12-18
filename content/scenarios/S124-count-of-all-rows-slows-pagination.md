---
id: S124
title: "A paginated list shows a total count, and the count query takes longer than the page itself"
difficulty: intermediate
module: indexing-query
scale_assumptions: "Hypothetical: a transactions table with 150 million rows; each list page shows the total number of matching rows; the total query takes 4 seconds and the page 40 ms. Numbers are for this exercise."
status: drafted
---

## Problem

Every page load runs a `COUNT(*)` over the matching rows to show "page 1 of 4,812,000". The count dominates the response time, and it changes every second, so the number is already wrong when the user reads it.

## Constraints

- Users need to know roughly how much there is and whether there is a next page.
- The page must load in under 300 ms.
- The count must not run on every request.

## Naive approach

Add `COUNT(*)` to the list query.

## Why it fails

Counting a large match set scans every matching row. The cost grows with the table, and for filtered queries the index may not help.

## Possible solutions

1. **Remove the exact total.** Show "more results" with keyset pagination; the next-page check is a single extra row ([Scenario S013](/scenarios/S013)).
2. **Approximate counts** from table statistics for unfiltered totals, or a counter maintained on write for common filters.
3. **Cache the count** for a short time with a clear "about" label.

Use option 1 by default. Option 2 or 3 is appropriate when product requirements truly need a number.

## Recommended architecture

- List API returns items and a `hasMore` flag from fetching one extra row.
- Totals, if shown, come from a cached aggregate refreshed on a schedule.
- The UI says "about" for approximate values.

## Execution flow

1. The list query fetches 21 rows for a page size of 20; if 21 arrive, `hasMore` is true, and the 21st row is dropped.
2. No count query runs on the request path.
3. A background job refreshes the aggregate every few minutes for the dashboard that needs it.

## Trade-offs

- Users cannot jump to a page number; most lists do not need that.
- Approximate totals can be off; label them.

## Edge cases

- **Very small result sets** can show an exact count cheaply; add the count only when the set is small.
- **Filters that change often** cannot use a single precomputed total; compute a count only if the filter's result set is bounded.

## Failure recovery

- If the aggregate job falls behind, the UI shows the last refresh time.

## Testing strategy

- Assert the list endpoint does not run a count query, using query logs in tests.
- Assert `hasMore` is correct at exact page boundaries.

## Interview cross-questions

1. Why is `COUNT(*)` expensive? (Answer: it must read every matching row or an index covering all of them.)
2. How do you know there is a next page without counting? (Answer: fetch one extra row.)
3. Why show "about"? (Answer: an exact number that changes constantly misleads more than an honest estimate.)
