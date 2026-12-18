---
id: S095
title: "Event search with five optional filters is slow when users combine them"
difficulty: intermediate
module: indexing-query
scale_assumptions: "Hypothetical: 10 million event rows; users filter by city, date range, category, price band and availability; each filter is optional; the query is built with string concatenation of conditions. Numbers are for this exercise."
status: drafted
---

## Problem

Searches with a few filters are fast. Searches with several filters, or with a combination nobody tested, take seconds. The query planner chooses poor plans because the filters vary from request to request.

## Constraints

- All combinations of optional filters must be fast.
- The API must not change for clients.
- Results must be correct for every combination.

## Naive approach

Build the WHERE clause from whichever filters are present, and add an index for each column.

## Why it fails

Single-column indexes do not serve combinations well, and the planner may choose a scan when one filter is unselective. Each combination can produce a different plan, and nobody checks them all.

## Possible solutions

1. **Composite indexes** matching the most common combinations and their order, such as city then date.
2. **Partial indexes** for common fixed filters, such as available events only.
3. **Search engine** for free-text and faceted search when combinations are very many. Indexing-based search is a separate design decision with its own sync and relevance costs.
4. **Parameterised queries with a fixed shape**, where unused filters are expressed as `($1 IS NULL OR city = $1)`. Plans can be unstable here, so test each combination.

Use option 1 and 2 first, and option 3 when combinations outgrow them. Option 4 needs careful testing.

## Recommended architecture

- The most common filter combinations measured from logs; indexes built for those.
- A query builder that emits only present filters, with parameters.
- A test matrix of combinations with `EXPLAIN` output checked.

## Execution flow

1. The request includes city and date; the query uses the composite index on city and date.
2. A request with only price falls back to a plan chosen by statistics; the test matrix shows it is acceptable.
3. Rare combinations are allowed to be slower and are monitored.

## Trade-offs

- Each index slows writes and uses storage.
- A search engine adds a system to run and keep in sync ([Scenario S019](/scenarios/S019)).

## Edge cases

- **Date ranges with no end** can make the index scan wide; cap the default range.
- **Availability** changes often; a partial index on it must be maintained as rows change.

## Failure recovery

- A slow combination is found in monitoring; the fix is an index for that combination, not a change to the API.

## Testing strategy

- Run every combination from the matrix with `EXPLAIN (ANALYZE, BUFFERS)` on a seeded table; assert no sequential scan on the large table for common combinations.
- Assert results match a reference implementation for random filters.

## Interview cross-questions

1. Why does column order in a composite index matter? (Answer: the index is sorted by the first column, so filters on that column narrow the scan first.)
2. Why is `IS NULL OR` risky? (Answer: a single plan must serve every case, which can be poor for some of them.)
3. When is a search engine the right answer? (Answer: when free-text relevance and many combinations make indexes impractical.)
