---
id: S182
title: "The admin search for customer emails takes ninety seconds and occasionally times out the database for everyone"
difficulty: intermediate
module: indexing-query
scale_assumptions: "Hypothetical: a customers table with 12 million rows; the admin tool searches with ILIKE on email and name, using a leading and trailing wildcard; support staff run about 200 searches a day. Numbers are for this exercise."
status: drafted
---

## Problem

Support searches use a pattern that matches anywhere in the email or name. No index can serve that pattern, so each search reads the whole table. Concurrent searches take the database's I/O, slowing checkout.

## Constraints

- Search must stay useful for partial matches.
- Checkout must not be affected by admin work.
- The admin tool should be fast for common cases.

## Naive approach

Add an index on the email column.

## Why it fails

A standard B-tree index serves prefix matches. A pattern with a leading wildcard cannot use it, so the index is never used for these searches.

## Possible solutions

1. **Trigram index** with the `pg_trgm` extension, supporting `ILIKE` with wildcards on both sides. The [PostgreSQL pg_trgm documentation](https://www.postgresql.org/docs/16/pgtrgm.html) describes the operator classes.
2. **Prefix search by default**, with an explicit option for infix search that is limited to a minimum length.
3. **Run admin searches on a replica** so they do not compete with checkout.
4. **Limit results** and require at least three characters, so the search does not return the whole table.

Use options 2 and 4 for the product rule, option 1 for the infix case, and option 3 for isolation.

## Recommended architecture

- Trigram index on lowered email and name for the infix search.
- Default search by exact or prefix match on indexed columns.
- Results capped at 50 with a note to refine.

## Execution flow

1. The support agent types three or more characters; the query uses the trigram index.
2. Results return in milliseconds for the capped set.
3. Heavy reports run on the replica.

## Trade-offs

- Trigram indexes are large and slow to update; measure the write cost.
- Replicas lag; admin searches see data a little late.

## Edge cases

- **Very short inputs** match too much; enforce the minimum length.
- **Case and accent differences** need normalisation in the index and the query.

## Failure recovery

- An admin query that runs too long is cancelled by the statement timeout for the admin role.

## Testing strategy

- Run the search with `EXPLAIN` before and after; assert the trigram index is used.
- Assert a search below the minimum length is rejected with a clear message.

## Interview cross-questions

1. Why can't a B-tree serve a leading wildcard? (Answer: the index is ordered from the start of the value, so a match in the middle gives no starting point.)
2. What does a trigram index store? (Answer: groups of three-character sequences from each value, which support substring matching.)
3. Why separate admin work from checkout? (Answer: a heavy scan competes for the same I/O and cache.)
