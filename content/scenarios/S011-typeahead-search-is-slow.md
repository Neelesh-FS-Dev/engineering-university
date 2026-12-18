---
id: S011
title: "Product typeahead takes 800 ms after the catalogue grew to 5 million rows"
difficulty: intermediate
module: indexing-query
scale_assumptions: "Hypothetical: 5 million products; 600 typeahead requests per second at peak; target p95 under 150 ms; the query matches on name prefix and filters by in-stock flag. Numbers are for this exercise."
status: drafted
---

## Problem

Typeahead on the search box was fast when the catalogue had 200,000 products. After a supplier import it takes 800 ms at p95, and the database CPU is at 90 percent during peak.

## Constraints

- Results must update as the user types, within the latency target.
- Results must respect the in-stock flag and a per-region price visibility rule.
- The fix must not require a new search cluster this quarter.

## Naive approach

```sql
SELECT id, name FROM products
WHERE lower(name) LIKE lower($1) || '%' AND in_stock
ORDER BY name LIMIT 10;
```

## Why it fails

- `lower(name)` in the predicate prevents a plain B-tree index on `name` from being used.
- The planner estimates the in-stock filter as selective, so it scans and sorts millions of rows.
- The query runs on every keystroke, so the load multiplies.

## Possible solutions

1. **Expression index matching the predicate.** `CREATE INDEX ON products (lower(name) text_pattern_ops) WHERE in_stock;` lets prefix search use the index. The [planner statistics](https://www.postgresql.org/docs/16/planner-stats.html) must be current, so run `ANALYZE` after the import.
2. **Debounce and cache.** Wait for a pause in typing and cache prefix results in Redis for a few minutes ([Lesson L011](/learn/redis-caching/redis-caching-strategies-and-stampedes)).
3. **Trigram index for infix search** if users need matches inside words, using the `pg_trgm` extension.

Use option 1 first, measure, then add option 2. Option 3 only if product requirements need infix matches.

## Recommended architecture

- Expression index with a partial predicate for in-stock items.
- Client debounce of about 150 ms and a minimum prefix length of two characters.
- Server cache keyed by region and normalised prefix.

## Execution flow

1. Import completes; a post-import job runs `ANALYZE products`.
2. Request for `ca` runs the prefix query; the planner uses the expression index with a bounded scan of the first ten matches.
3. Repeated prefixes are served from cache.

## Trade-offs

- Partial indexes help only queries that include the same predicate; a change to the in-stock rule means changing the index.
- A cache introduces staleness of a few minutes for stock changes; show stock on the product page from the source.

## Edge cases

- **Non-ASCII product names.** Normalise with the same function in the index and the query.
- **Very short prefixes** match half the catalogue. Require two characters.

## Failure recovery

- If the index build locks writes, use `CREATE INDEX CONCURRENTLY` on the live table.
- If CPU stays high, rate limit typeahead per session.

## Testing strategy

- Run `EXPLAIN (ANALYZE, BUFFERS)` before and after on a copy with 5 million rows, and record the plan change.
- Load test at 600 requests per second and assert p95 under 150 ms.
- A regression test that asserts the plan uses an index scan.

## Interview cross-questions

1. Why does `lower(name) LIKE` prevent an index scan? (Answer: the index stores `name`, not `lower(name)`, so the expression must be indexed.)
2. Why `text_pattern_ops`? (Answer: with a non-C collation, prefix `LIKE` needs this operator class.)
3. How do you know the index is used? (Answer: the `EXPLAIN` output shows an index scan with the buffer counts dropping.)
