---
id: S118
title: "Autocomplete keeps suggesting a product that was discontinued last week"
difficulty: intermediate
module: indexing-query
scale_assumptions: "Hypothetical: a suggestion index is rebuilt nightly from the catalogue; discontinued products are removed from the catalogue immediately; the suggestion service caches responses for one hour. Numbers are for this exercise."
status: drafted
---

## Problem

A discontinued product still appears as a suggestion for days. Selecting it opens a page that says the product is not found. Customers see it as a broken site.

## Constraints

- Suggestions must not point to unavailable products.
- The index can be rebuilt on a schedule, but removals must take effect faster.
- The cache must not keep removed items long.

## Naive approach

Rebuild the suggestion index more often.

## Why it fails

A more frequent rebuild shortens the gap but does not close it, and it adds load. The cache also keeps the suggestion for an hour regardless.

## Possible solutions

1. **Filter suggestions against availability** at response time, by checking the returned IDs against the catalogue's active set, which is cheap if it is cached with a short lifetime.
2. **Propagate removals** to the suggestion index as events, so the index drops the item within seconds.
3. **Shorter cache lifetime** for suggestions that depend on availability.

Use option 1 as a guard and option 2 for the normal path. Option 3 keeps the guard fresh.

## Recommended architecture

- Suggestion index updated incrementally from catalogue events.
- A response filter that removes unavailable IDs before returning.
- Cache keys include the catalogue version for the affected prefix, or the TTL is kept short.

## Execution flow

1. A product is discontinued; the catalogue publishes the event.
2. The suggestion index removes it within seconds; the response filter drops it until then.
3. The cache entries for prefixes containing the product expire or are invalidated.

## Trade-offs

- A response filter adds a lookup per suggestion.
- Incremental indexing is more complex than a nightly rebuild, which should remain as the correctness backstop.

## Edge cases

- **Products returning** to the catalogue must reappear; the event must cover both directions.
- **Search by exact ID** should not be affected by suggestion filtering.

## Failure recovery

- The nightly rebuild corrects any drift from missed events.

## Testing strategy

- Discontinue a product; assert it stops appearing within the target time.
- Assert the response filter removes an ID that is missing from the active set.

## Interview cross-questions

1. Why filter at response time? (Answer: the index may lag, and the filter closes the gap.)
2. Why keep the nightly rebuild? (Answer: a backstop for missed events.)
3. What is the cost of a short cache? (Answer: more calls to the suggestion service.)
