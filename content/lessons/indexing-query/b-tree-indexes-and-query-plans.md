---
id: L009
slug: b-tree-indexes-and-query-plans
module: indexing-query
order: 1
day: 9
title: "B-tree indexes, query plans and pagination"
summary: "How a B-tree index finds rows, when the planner ignores an index, how column order in a composite index decides what it can serve, why offset pagination slows down, and how to read EXPLAIN ANALYZE."
difficulty: intermediate
prerequisites: [L008]
tags: [postgresql, indexes, btree, explain, query-optimisation, pagination, performance]
related: [L008, L010]
status: drafted
quiz:
  - question: "A table has an index on (country, created_at). Which query can use the index for the filter and the sort together?"
    options:
      - "WHERE created_at > x ORDER BY country"
      - "WHERE country = 'IN' ORDER BY created_at"
      - "WHERE payload LIKE '%abc%'"
      - "ORDER BY random()"
    answer: 1
    explanation: "A B-tree sorts by the first column, then the second. An equality on country narrows the index to one contiguous range, which is already ordered by created_at, so no separate sort is needed."
  - question: "Why does OFFSET 900000 LIMIT 20 get slower as the offset grows?"
    options:
      - "The database must read and discard the first 900,000 matching rows before returning the 20 you asked for."
      - "LIMIT becomes more expensive per row."
      - "Indexes stop working above a million rows."
      - "The result is cached on disk."
    answer: 0
    explanation: "Offset pagination has no starting point to seek to. The engine walks past every skipped row. Keyset pagination resumes from the last seen key with WHERE id > last, so the cost stays flat."
  - question: "EXPLAIN shows a Seq Scan on a large table with a selective filter. What is the first thing to check?"
    options:
      - "Whether the query is written in uppercase."
      - "Whether an index exists on the filter column (or a composite index that starts with it), and whether statistics are current."
      - "Whether the table has more than one primary key."
      - "Whether the database server has enough CPU."
    answer: 1
    explanation: "A sequential scan is the right plan when a filter matches most rows. If the filter is selective, check for a usable index and run ANALYZE so the planner has accurate row estimates."
interview:
  - question: "How does a B-tree index find a row, and what does a range scan cost?"
    level: beginner
    answer: "A B-tree stores sorted keys in pages arranged in a balanced tree. A point lookup reads the root, descends through a few internal pages, and reaches a leaf that points to the row's location. The depth is logarithmic in the number of rows, usually three or four levels for millions of rows. A range scan finds the first matching leaf, then follows the leaf pages in order until the range ends, so its cost is the depth plus the number of matching entries. Each matching entry may also require a heap fetch to read the row, unless the index covers every needed column."
    signal_source: author
    follow_ups:
      - "What is an index-only scan, and what does the visibility map have to do with it?"
      - "Why does a random UUID primary key cause more page splits than a sequential ID?"
  - question: "Your API paginates a feed with OFFSET and the last pages time out. What do you change?"
    level: intermediate
    answer: "Move to keyset (cursor) pagination. Order by a unique, indexed sort key, and return the last key of each page as an opaque cursor. The next request filters WHERE (created_at, id) < (cursor values) and takes the limit. The database seeks directly to the position through the index, so page 1 and page 10,000 cost about the same. Trade-offs: you cannot jump to an arbitrary page number, and inserts during paging can shift results, which feed products usually accept. Include the id as a tie-breaker so equal timestamps do not skip or repeat rows."
    signal_source: author
    follow_ups:
      - "How do you build the index for (created_at, id) keyset paging?"
      - "What do you show for the total count of results?"
  - question: "A query is fast in staging and slow in production with the same indexes. What could cause that?"
    level: senior
    answer: "The most common causes are different data distribution and stale statistics. The planner chooses plans from estimated row counts. If production has skewed values (one country holds 80 percent of rows) or ANALYZE has not run after large loads, the planner may pick a sequential scan or a poor join order. Other causes include different parameter values (a plan cached for a generic parameter), a cold cache, a larger working set that no longer fits in memory, or bloat from many updates. Compare EXPLAIN (ANALYZE, BUFFERS) output from both environments with the same parameters, and check pg_stats for the column."
    signal_source: author
    follow_ups:
      - "What does a generic plan versus a custom plan mean for prepared statements?"
      - "How would you use extended statistics for correlated columns?"
references:
  - title: "Index Types"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/indexes-types.html
    type: official-docs
    difficulty: intermediate
    why: "B-tree operators and the index types PostgreSQL offers."
  - title: "Index-Only Scans and Covering Indexes"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/indexes-index-only-scans.html
    type: official-docs
    difficulty: advanced
    why: "When an index-only scan avoids heap access, and the role of the visibility map."
  - title: "Planner Statistics"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/planner-stats.html
    type: official-docs
    difficulty: advanced
    why: "What ANALYZE collects and how the planner uses it to estimate rows."
  - title: "EXPLAIN"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/sql-explain.html
    type: official-docs
    difficulty: intermediate
    why: "Options for EXPLAIN, including ANALYZE and BUFFERS, used in this lesson."
  - title: "Use The Index, Luke"
    source: Markus Winand
    url: https://use-the-index-luke.com/
    type: article
    difficulty: intermediate
    why: "A practical guide to how SQL indexes work and why queries ignore them."
  - title: "pg_trgm: trigram indexes"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/pgtrgm.html
    type: official-docs
    difficulty: intermediate
    why: "Indexes that support substring search such as LIKE '%term%'."
---

## What is it

An index is a separate data structure that lets the database find rows matching a condition without reading the whole table. In PostgreSQL, the default index type is the B-tree. It keeps keys in sorted order and supports equality, range and ordering queries. Most of the performance work on relational databases is deciding which indexes to build, checking that the planner uses them, and removing the ones that cost more than they save.

A query plan is the database's chosen method for executing a statement: which tables to read, which indexes to use, in what order to join, and whether to sort. `EXPLAIN` prints the plan, and `EXPLAIN ANALYZE` runs the query and adds the real counts and timings beside the estimates.

## Why does it exist

Without an index, finding rows that match a condition requires reading every row. For a table of a million rows, that is a million comparisons and roughly as many page reads, even if the query returns twenty rows. An index trades storage and write cost for much faster reads. The design question is always which reads matter enough to pay for the index, and how that cost grows as writes increase.

## Prerequisites

- You should know the storage model from [Lesson L008](/learn/databases/sql-nosql-and-storage-internals): pages, tuples and MVCC.
- You should be comfortable with `WHERE`, `ORDER BY` and `LIMIT`.
- Basic knowledge of logarithms helps for the complexity discussion.

## How it works internally

**Structure.** A B-tree has a root page, internal pages and leaf pages. Each internal entry holds a key and a pointer to a child. Each leaf entry holds a key and the location of a row (in PostgreSQL, the row's `ctid`, or the primary key for some index-only scans). Leaves are linked in order, so a range scan can walk them without going back up the tree.

**Lookup.** A search starts at the root, compares the key with the entries, and descends to the correct child. Each level costs one page read. For a million rows with a few hundred keys per page, the tree is usually three or four levels deep.

**Composite indexes.** An index on `(a, b)` sorts by `a`, then by `b` within each value of `a`. It serves a filter on `a`, a filter on `a` and `b`, and an order by `a` then `b`. It does not serve a filter on `b` alone efficiently, because the rows with a given `b` are spread across the whole index.

**Index scans.** The planner can use an index scan (follow the index, then fetch each row from the heap), a bitmap scan (collect matching locations, then read pages in physical order), or an index-only scan (answer from the index alone, when every needed column is in the index and the visibility map shows the pages are all visible).

**Visibility and index-only scans.** Index entries do not record whether a row version is visible to a transaction. An index-only scan can skip heap fetches only for pages that the visibility map marks as all-visible. Freshly updated tables need vacuum before index-only scans become effective. Lesson L008 explains why.

**Statistics and the planner.** The planner estimates how many rows each condition matches, using statistics gathered by `ANALYZE`: most common values, histograms and the number of distinct values. A wrong estimate leads to a wrong plan. The [PostgreSQL planner statistics documentation](https://www.postgresql.org/docs/16/planner-stats.html) describes what is collected.

**Write cost.** Every index must be updated on each insert, and on updates to its columns. A table with ten indexes writes ten extra structures per row.

## Step-by-step execution flow

For `SELECT id, created_at FROM events WHERE country = 'IN' ORDER BY created_at DESC LIMIT 20`:

1. The planner estimates the rows matching `country = 'IN'`, using statistics.
2. Without a suitable index, it plans a sequential scan of every page, a filter on each row, and a top-N sort. Parallel workers split the work.
3. With the composite index `(country, created_at DESC)`, it plans a single index scan that starts at the first `'IN'` entry. The entries are already in `created_at` descending order, so the scan stops after 20 entries and no sort is needed.
4. The executor fetches the matching rows from the heap for each index entry, unless the query needs only indexed columns.

## Architecture

```mermaid
flowchart TB
  Q[SELECT ... WHERE country = 'IN' ORDER BY created_at DESC LIMIT 20] --> PL[Planner]
  ST[(pg_statistic: row estimates)] --> PL
  PL -->|cheap estimate| IS[Index scan on (country, created_at)]
  PL -->|expensive estimate| SS[Parallel sequential scan + top-N sort]
  IS --> H[(Heap: table pages)]
  SS --> H
```

The planner's choice depends on the statistics. Stale or misleading statistics can lead it to the wrong branch.

## Real-world analogy

A book index at the back of a textbook. To find every mention of "B-tree", you do not read the whole book; you look up the term in the index and jump to the pages. A composite index is an index sorted by chapter and then by page: looking up a chapter gives you its pages already in order. Keyset pagination is like a bookmark: you return to where you stopped, instead of counting from the first page each time.

## Practical example

The numbers below were measured on a local PostgreSQL 16 instance with a table of one million rows (five countries, one timestamp per row, generated with `generate_series`). The machine is a laptop, so treat the figures as relative, not as benchmarks.

| Query | Plan | Execution time |
|---|---|---|
| Filter on country, order by created_at, limit 20 (no composite index) | Parallel sequential scan, top-N sort | 24.7 ms |
| Same query with index `(country, created_at DESC)` | Index scan, stops after 20 entries | 0.028 ms |
| `ORDER BY id OFFSET 900000 LIMIT 20` | Index-only scan reads 900,020 entries | 62.8 ms |
| `WHERE id > 900000 ORDER BY id LIMIT 20` (keyset) | Index-only scan reads 20 entries | 0.016 ms |

The composite index removes the sort and most of the reads. The keyset query seeks to the start position through the primary key index, so its cost does not depend on how deep into the table it starts.

To reproduce the plans, create the table and index, run `ANALYZE`, and then compare:

```sql
create index events_country_created on events (country, created_at desc);
analyze events;
explain (analyze, buffers)
select id, created_at from events where country = 'IN' order by created_at desc limit 20;
```

## Production-level code examples

Keyset pagination with a stable tie-breaker, written for a feed sorted by time with an opaque cursor:

```ts
type Cursor = { createdAt: string; id: number };

export function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify(c)).toString('base64url');
}

export function decodeCursor(raw: string): Cursor {
  const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  if (typeof parsed.createdAt !== 'string' || !Number.isInteger(parsed.id)) {
    throw new Error('invalid cursor');
  }
  return parsed;
}

export async function listEvents(db: Db, country: string, limit: number, cursor?: string) {
  const size = Math.min(Math.max(limit, 1), 100); // bound the page size
  const after = cursor ? decodeCursor(cursor) : null;
  const rows = await db.query(
    `SELECT id, created_at
       FROM events
      WHERE country = $1
        AND ($2::timestamptz IS NULL OR (created_at, id) < ($2::timestamptz, $3::bigint))
      ORDER BY created_at DESC, id DESC
      LIMIT $4`,
    [country, after?.createdAt ?? null, after?.id ?? null, size + 1],
  );
  const hasMore = rows.length > size;
  const page = rows.slice(0, size);
  const last = page[page.length - 1];
  return {
    items: page,
    nextCursor: hasMore && last ? encodeCursor({ createdAt: last.created_at, id: last.id }) : null,
  };
}
```

The index that serves this query is `(country, created_at DESC, id DESC)`. Without `id` in the index, the row-value comparison can still work, but the planner may need an extra sort for ties. The page size is capped so a client cannot request a million rows. The `size + 1` lookahead tells the client whether another page exists without a separate count query.

## Trade-offs

- **More indexes versus faster writes.** Each index speeds some reads and slows every write to its columns. Remove indexes that the query log does not use.
- **Composite versus several single-column indexes.** A composite index serves the queries that match its column order. Single-column indexes can be combined with bitmap scans, but they are rarely as fast for ordered pages.
- **Keyset versus offset pagination.** Keyset is fast and stable under inserts, but it cannot jump to page N. Offset supports page numbers and is simpler, but it slows down and can repeat or skip rows when data changes.
- **Partial indexes versus full indexes.** A partial index covers only rows matching a condition, such as `WHERE status = 'pending'`. It is smaller and faster for that case, and useless for queries that do not match the condition.

## Performance implications

- A B-tree lookup costs a few page reads, but a sequential scan costs every page. The break-even point depends on how many rows match and how many pages they occupy.
- Index-only scans avoid heap reads only when the visibility map is current. Run vacuum on tables with frequent updates.
- Random primary keys such as UUIDv4 spread inserts across the index, which causes more page splits and cache misses than sequential keys. UUIDv7 or a sequence reduces that cost.
- `LIKE '%term%'` cannot use a B-tree. Use a trigram index (`pg_trgm`) or a full-text index for substring search.
- Functions on indexed columns, such as `lower(email) = ...`, need an index on the expression, not on the column.

## Security considerations

- Indexes do not enforce access control. Row-level security applies to every access path, including index scans, but a query plan can reveal row counts through timing. Treat `EXPLAIN` output as sensitive in multi-tenant systems.
- Cursors are visible to clients. Encode them so that tampering cannot expose other tenants' rows: include the tenant in the query filter, and never trust the cursor for authorisation.
- Limit page sizes and query time. An unbounded query on an indexed column can still scan millions of rows.

## Scalability considerations

- Index size grows with the table. A large index that does not fit in memory turns cheap lookups into disk reads. Check `pg_relation_size` for the indexes you rely on.
- Partitioning by time lets each partition keep a small index, and lets old partitions drop without rebuilding indexes.
- Creating an index on a large table locks writes unless you use `CREATE INDEX CONCURRENTLY`, which takes longer but does not block writes.

## Common mistakes

- **Indexing every column.** Each index costs writes, space and vacuum time.
- **Wrong column order.** An index on `(created_at, country)` does not help a filter on `country` alone.
- **Function on the column.** `WHERE date(created_at) = ...` ignores a plain index on `created_at`.
- **Implicit type conversion.** Comparing an indexed `text` column with an integer parameter can prevent index use.
- **Trusting estimates without ANALYZE.** After a large load, run ANALYZE before judging a plan.
- **Using OFFSET for infinite scroll.** It gets slower as the user scrolls further.

## Edge cases and failure scenarios

- **Ties in the sort key.** Two rows with the same timestamp can be skipped or repeated across pages unless the cursor includes a unique tie-breaker.
- **Concurrent inserts during paging.** New rows at the top shift offset pages, producing duplicates. Keyset pagination avoids that for the forward direction.
- **Plan flip.** A plan that is fast for one parameter value can be slow for another (skewed data). Prepared statements may reuse a generic plan that suits the average case but not a rare value.
- **Index bloat.** Frequent updates to indexed columns leave dead entries. `REINDEX CONCURRENTLY` or vacuum restores the size.
- **Failed `CREATE INDEX CONCURRENTLY`.** It leaves an invalid index behind. Drop it and retry.

## Debugging and troubleshooting

1. **Start with EXPLAIN ANALYZE.** Compare estimated rows with actual rows. A large gap points to stale statistics or skewed data.
2. **Add BUFFERS.** `EXPLAIN (ANALYZE, BUFFERS)` shows pages read from cache and disk. A plan that reads thousands of pages for twenty rows is the target.
3. **Check the statistics.** `select * from pg_stats where tablename = 'events' and attname = 'country';` shows the distribution the planner uses.
4. **Find unused indexes.** `pg_stat_user_indexes` shows `idx_scan`. An index with zero scans since the last statistics reset is a candidate for removal, after you confirm it is not needed for a rare report.
5. **Find slow queries.** Enable `pg_stat_statements` and sort by total time, not only by average.

## Best practices

- Design indexes from the queries you run. Start from the access patterns, not from the columns.
- Use composite indexes with equality columns first, then range or sort columns.
- Use keyset pagination for any list that can grow beyond a few hundred rows.
- Keep statistics current, and vacuum tables with heavy updates.
- Measure with `EXPLAIN (ANALYZE, BUFFERS)` on production-sized data, not on a small sample.
- Create indexes concurrently on live tables.

## Frequently asked questions

**Does an index always speed up a query?** No. For a filter that matches most of the table, a sequential scan is faster. The planner knows this and chooses accordingly.

**Why did the planner ignore my index?** Common reasons: the filter matches many rows, statistics are stale, the column is wrapped in a function, or the types do not match.

**Are primary keys indexes?** Yes. PostgreSQL creates a unique B-tree index for every primary key.

**Should I use a hash index?** Hash indexes support only equality and have been WAL-logged since PostgreSQL 10. A B-tree is almost always the better default because it also supports ranges and ordering.

## Interview questions

**Q: How does a B-tree index find a row, and what does a range scan cost?**
A lookup descends a few levels of sorted pages to a leaf that points to the row. A range scan descends once and then follows leaf pages in order. The cost is the depth plus the number of matching entries, plus a heap fetch for each entry unless the index covers the query.

**Q: Your API paginates with OFFSET and the last pages time out. What do you change?**
Move to keyset pagination with an indexed sort key and a unique tie-breaker. The client sends back an opaque cursor, and the query seeks past it through the index. The trade-off is that arbitrary page numbers are no longer possible.

**Q: A query is fast in staging and slow in production with the same indexes. Why?**
Usually data distribution or stale statistics: the planner estimates from skewed or outdated statistics and picks a poor plan. Compare `EXPLAIN (ANALYZE, BUFFERS)` in both environments with the same parameters and check `pg_stats`.

## Practical assignment

1. Create the one-million-row `events` table from this lesson, run the four queries with and without the composite index, and record execution times on your machine.
2. Change the data so that one country holds 80 percent of rows. Run `ANALYZE` and compare the plan for a rare country and for the dominant one.
3. Implement the keyset endpoint in the example against a local database. Test that pages do not repeat or skip rows when you insert a new row between requests.
4. Find an index in a real database you use (or a test database) with zero scans in `pg_stat_user_indexes`, and write a short note on whether to remove it.

## Revision notes

- A B-tree is sorted and balanced. Lookups cost a few page reads; range scans follow leaves in order.
- Composite index `(a, b)` serves filters and sorts on `a`, then `b`. Column order matters.
- EXPLAIN shows the plan; EXPLAIN ANALYZE adds real rows and time; add BUFFERS for pages read.
- The planner uses statistics. Run ANALYZE after large loads.
- OFFSET walks past skipped rows; keyset pagination seeks to the last key.
- Every index costs writes. Remove unused ones.
- Create indexes with CONCURRENTLY on live tables.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
