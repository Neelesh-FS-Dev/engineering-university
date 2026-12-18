---
id: L008
slug: sql-nosql-and-storage-internals
module: databases
order: 1
day: 8
title: "SQL, NoSQL and database storage internals"
summary: "How a relational database stores rows, keeps several versions of them for concurrent readers, and writes to disk; how B-trees and LSM trees differ; and how to choose between relational and non-relational stores."
difficulty: intermediate
prerequisites: [L002]
tags: [sql, postgresql, mvcc, storage, btree, lsm, nosql, replication]
related: [L009, L010]
status: drafted
quiz:
  - question: "After an UPDATE in PostgreSQL, what happens to the old version of the row?"
    options:
      - "It is overwritten in place, so the old value is lost."
      - "A new row version is written, and the old version stays visible to transactions that started before the update until VACUUM removes it."
      - "It is moved to a separate log file that is never read again."
      - "The table is locked until the old version is deleted."
    answer: 1
    explanation: "PostgreSQL uses multi-version concurrency control (MVCC). An UPDATE creates a new tuple version; readers keep seeing the version that matches their snapshot. VACUUM later reclaims versions that no transaction can see."
  - question: "Why do LSM-tree storage engines suit write-heavy workloads?"
    options:
      - "They never write to disk."
      - "Writes are appended sequentially to memory and to a log, and sorted files are merged later, so writes avoid random disk seeks."
      - "They store only one version of each key."
      - "They need no compaction."
    answer: 1
    explanation: "An LSM tree buffers writes in memory, flushes sorted runs, and merges them in background compaction. Sequential writes are cheap; the cost moves to reads (which may check several levels) and to compaction work."
  - question: "A query filters on country and sorts by created_at. Which index is most likely to help?"
    options:
      - "An index on created_at only, in any order."
      - "A composite index on (country, created_at), so the filter and the sort can use one ordered structure."
      - "No index, because sorting is free."
      - "A hash index on the whole row."
    answer: 1
    explanation: "A B-tree on (country, created_at) keeps rows ordered by country and then by time, so a filter on country returns rows already in created_at order. Lesson L009 covers how to verify this with EXPLAIN."
interview:
  - question: "Explain MVCC to a backend engineer. What does a long-running read transaction cost?"
    level: intermediate
    answer: "With MVCC, each transaction sees a snapshot of committed data as of its start (or of each statement, depending on the isolation level). Writers create new row versions instead of blocking readers, so readers never wait for writers. The cost is that old versions must be kept until no snapshot needs them. A long-running transaction holds back the cleanup horizon, so dead versions accumulate, tables and indexes grow, and VACUUM cannot remove them. Keep transactions short, and watch for idle-in-transaction sessions."
    signal_source: author
    follow_ups:
      - "What is transaction ID wraparound, and why does VACUUM matter for it?"
      - "How does this differ from a database that uses two-phase locking for reads?"
  - question: "B-tree or LSM tree? When would you pick each?"
    level: advanced
    answer: "B-trees update pages in place, so reads are predictable and fast, and they suit read-heavy OLTP workloads with range queries. LSM trees append writes and compact later, so write throughput is high and write amplification is controlled, at the cost of read amplification and compaction load. Choose a B-tree for general relational workloads and an LSM tree for high-volume ingestion, time-series data, or key-value stores with many writes. Many engines offer both, and the right choice depends on the read/write ratio and the latency budget."
    signal_source: author
    follow_ups:
      - "What is write amplification, and how do you measure it?"
      - "Why are Bloom filters used with LSM trees?"
  - question: "When would you choose a document store over PostgreSQL with JSONB?"
    level: beginner
    answer: "PostgreSQL with JSONB handles many document-shaped workloads well, and gives transactions, constraints and SQL joins across tables. A dedicated document or key-value store is worth considering when the access pattern is almost entirely by key, the data is naturally partitioned by one key with very high throughput, or you need horizontal write scaling that the relational system cannot provide for your workload. Do not choose a NoSQL store to avoid designing a schema; the schema still exists, it just moves into the application."
    signal_source: author
    follow_ups:
      - "What does eventual consistency change for a shopping cart?"
      - "How would you migrate from documents to tables later?"
references:
  - title: "Write-Ahead Logging (WAL) introduction"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/wal-intro.html
    type: official-docs
    difficulty: intermediate
    why: "Why a commit is durable once the WAL is flushed, before table pages are written."
  - title: "Concurrency Control (MVCC)"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/mvcc.html
    type: official-docs
    difficulty: advanced
    why: "The formal rules for row versions, snapshots and visibility."
  - title: "Routine Vacuuming"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/routine-vacuuming.html
    type: official-docs
    difficulty: intermediate
    why: "Why VACUUM reclaims dead tuples and freezes transaction IDs."
  - title: "High Availability, Load Balancing, and Replication"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/high-availability.html
    type: official-docs
    difficulty: intermediate
    why: "Synchronous and asynchronous replication and their trade-offs."
  - title: "Row Security Policies"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/ddl-rowsecurity.html
    type: official-docs
    difficulty: intermediate
    why: "The row-level security model used by the learner-state migration."
  - title: "Index Types"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/indexes-types.html
    type: official-docs
    difficulty: intermediate
    why: "B-tree, hash, GIN and other index types and what each supports."
  - title: "Designing Data-Intensive Applications"
    source: Martin Kleppmann (O'Reilly)
    url: https://dataintensive.net/
    type: book
    difficulty: advanced
    why: "The standard book on storage engines, replication and consistency trade-offs."
  - title: "Apache Cassandra documentation"
    source: Apache Software Foundation
    url: https://cassandra.apache.org/doc/latest/
    type: official-docs
    difficulty: advanced
    why: "A production wide-column store with a log-structured storage engine."
---

## What is it

A database is a program that stores data durably, answers queries over it, and lets many clients read and write at the same time without corrupting it. Relational databases such as PostgreSQL store data in tables with a fixed schema, enforce constraints, and answer questions with SQL. NoSQL is a broad label for systems that trade some of those guarantees or that structure data differently: document stores, key-value stores, wide-column stores and graph databases.

This lesson covers what happens inside a relational engine when you insert or update a row, the two families of on-disk structures that most engines use, and how to choose among the broad categories of store.

## Why does it exist

A database must do three things at once: keep data correct when many clients change it, survive crashes without losing committed work, and answer queries quickly. Those goals pull against each other. Locking every read while a write is in progress makes reads wait. Writing data in place makes crashes dangerous. Keeping everything in memory makes large datasets impossible. Each design choice in a storage engine is a trade-off among these goals.

## Prerequisites

- You should be able to write basic SQL: `SELECT`, `INSERT`, `UPDATE`, `JOIN`, `WHERE`, `GROUP BY`.
- You should know what a transaction is at a high level; the details are in [Lesson L010](/learn/transactions-locking/isolation-locking-and-idempotency).
- Lesson L002 explains why one slow operation can hold up others, which applies to long transactions too.

## How it works internally

**Pages and tuples.** PostgreSQL stores table data in fixed-size pages, normally 8 kilobytes. A row is a tuple inside a page. Indexes point to tuples by their location (a page number and an offset, called a `ctid`).

**Write-ahead log.** Before a change is applied to a page in memory, the change is written to the write-ahead log (WAL) and flushed to disk at commit. If the server crashes, replay of the WAL restores committed changes. This is how durability is achieved without writing every page on every commit. The [PostgreSQL WAL documentation](https://www.postgresql.org/docs/16/wal-intro.html) describes it.

**MVCC.** Each tuple records the transaction that created it (`xmin`) and, if it has been deleted or replaced, the transaction that did so (`xmax`). A transaction sees a tuple if its creator has committed before the transaction's snapshot and the replacer has not. An `UPDATE` does not change the row in place: it marks the old tuple as superseded and inserts a new one. Readers keep seeing the old version while the update is in progress. [The MVCC chapter](https://www.postgresql.org/docs/16/mvcc.html) gives the formal rules.

The demonstration below runs in a lab database and shows the effect. Row 1 starts with `xmin` 732. After an update, the row returned is a new version with `xmin` 733.

```sql
create table accounts (id int primary key, owner text, balance numeric(12,2));
insert into accounts values (1, 'Asha', 100.00), (2, 'Ravi', 50.00);
select xmin, xmax, id, balance from accounts order by id;
-- xmin 732, id 1, balance 100.00
update accounts set balance = balance - 25 where id = 1;
select xmin, xmax, id, balance from accounts order by id;
-- xmin 733, id 1, balance 75.00  (a new version; the old one is still on the page)
```

**VACUUM.** Old tuple versions occupy space until VACUUM finds that no active snapshot can see them. Autovacuum does this in the background. VACUUM also freezes old transaction IDs so the counter does not wrap around, which the [routine vacuuming chapter](https://www.postgresql.org/docs/16/routine-vacuuming.html) explains.

**B-tree indexes.** A B-tree stores keys in sorted order in pages arranged as a balanced tree. A lookup reads a few pages from the root to a leaf. Range scans follow leaf pages in order. Updates modify pages in place and split pages when they overflow. Lesson L009 covers indexes in detail.

**LSM trees.** A log-structured merge tree buffers writes in an in-memory sorted structure (a memtable). When it is full, the memtable is flushed to disk as an immutable sorted file. Background compaction merges files to remove overwritten and deleted keys. Writes are sequential and cheap; reads may consult several files, so engines add Bloom filters and indexes to skip files that cannot contain the key. RocksDB, Cassandra and many key-value stores use this design.

**Replication.** A primary streams its WAL to standbys. Standbys replay it and can serve reads. Asynchronous replication can lose the most recent commits if the primary fails before they are sent. Synchronous replication waits for a standby to confirm, at the cost of latency. The [high availability documentation](https://www.postgresql.org/docs/16/high-availability.html) covers the options.

**Document and key-value stores.** A document store keeps records as nested documents, usually JSON-like, and indexes selected fields. A key-value store maps keys to values and offers little beyond lookups and simple range operations. Both usually shard data by a key, so a query that does not include the shard key may touch every shard.

## Step-by-step execution flow

An `UPDATE accounts SET balance = balance - 25 WHERE id = 1` in PostgreSQL:

1. The planner chooses an index scan on the primary key to find the current version of row 1.
2. The executor checks visibility of the found tuple against the transaction's snapshot.
3. It writes a new tuple with the new balance and `xmin` set to the current transaction. The old tuple's `xmax` is set to the same transaction.
4. The index entries are updated, or, if the update does not change indexed columns and there is room on the page, a heap-only tuple avoids index changes.
5. The change is written to the WAL. The row lock is held until commit.
6. At commit, the WAL is flushed to disk and the transaction is marked committed. Other sessions now see the new version.
7. Later, VACUUM removes the old version once no snapshot can see it.

## Architecture

```mermaid
flowchart TB
  C[Client] --> P[Query planner and executor]
  P --> BP[Shared buffer cache: 8 KB pages]
  P --> W[WAL buffer]
  W -->|flush on commit| WD[(WAL on disk)]
  BP -->|checkpoint or background writer| TD[(Table and index files)]
  WD -->|stream| S[Standby replicas]
  TD --> V[VACUUM: remove dead tuples]
```

Commits are durable once the WAL reaches disk. Table files are updated later, in the background, so the slowest disk write is not on the commit path for every change.

## Real-world analogy

A library that never tears out a page when a book is revised. When an author updates a chapter, a new page is printed and inserted, and the old page stays in the stacks until every reader who started with the old edition has finished. Readers always see a consistent edition. A janitor (VACUUM) removes the superseded pages once nobody is still reading them. The librarian's logbook (the WAL) records every change, so the library can rebuild the shelves after a fire.

## Practical example

A common design question is how to store an order with a variable set of attributes. Relational and document approaches can both work. In PostgreSQL, a JSONB column keeps the flexible part and ordinary columns keep the parts that must be queried and constrained.

```sql
create table orders (
  id          bigint generated always as identity primary key,
  customer_id bigint not null references customers (id),
  status      text   not null check (status in ('pending', 'paid', 'shipped', 'cancelled')),
  total_cents bigint not null check (total_cents >= 0),
  attributes  jsonb  not null default '{}'::jsonb,   -- flexible, rarely filtered
  created_at  timestamptz not null default now()
);

create index orders_customer_created on orders (customer_id, created_at desc);
create index orders_attributes_gin on orders using gin (attributes jsonb_path_ops);
```

The `check` constraints protect invariants in the database, which the application alone cannot guarantee under concurrency. The GIN index supports containment queries such as `attributes @> '{"gift": true}'`.

## Production-level code examples

Reading an account balance and writing it back from application code is the classic lost-update bug. The version below moves the arithmetic into the database, where it runs atomically:

```ts
// Safe under concurrency: the database applies the change to the current row version.
export async function debit(db: Db, accountId: number, amountCents: number): Promise<boolean> {
  const result = await db.query(
    `UPDATE accounts
       SET balance = balance - $2
     WHERE id = $1 AND balance >= $2
     RETURNING balance`,
    [accountId, amountCents],
  );
  return result.rowCount === 1; // false means insufficient funds or no such account
}
```

The `WHERE balance >= $2` clause makes the check part of the write, so two concurrent debits cannot both pass a check that only one of them could satisfy. Lesson L010 covers when this single-statement approach is not enough.

## Trade-offs

- **Relational versus document.** Relational gives joins, constraints and transactions across tables. Documents give flexible shape and locality for reading one aggregate. A product catalogue with varied attributes may suit documents; an order ledger with invariants suits relations.
- **B-tree versus LSM.** B-trees give predictable reads at the cost of random writes. LSM trees give fast writes at the cost of read checks and compaction.
- **Strong consistency versus availability.** A replicated store that waits for every replica is consistent but slower and less available during partitions. Asynchronous replication is faster and can lose recent writes on failover.
- **Schema-on-write versus schema-on-read.** Constraints catch bad data early. Flexible schemas delay the decision to read time, which moves bugs into the reader.

## Performance implications

- Each update writes a new tuple, so update-heavy tables need more space and more vacuum work. Lower `fillfactor` on hot tables to leave room for heap-only tuples.
- Long transactions block cleanup, so the table keeps growing. Watch `pg_stat_activity` for `idle in transaction` sessions.
- Sequential scans read every page. A query that returns a small fraction of rows needs an index, which Lesson L009 measures.
- Many small commits cost a WAL flush each. Batch writes where the application can tolerate it.
- Connection pooling matters: each PostgreSQL connection is a process. Several hundred direct connections waste memory and CPU.

## Security considerations

- Use least-privilege roles per service. The application role should not own tables or run DDL.
- Enable row-level security where tenants share tables. The migration in this project shows the pattern for per-user rows.
- Encrypt connections with TLS, and encrypt backups and replicas.
- Parameterise every query. String concatenation is the usual source of SQL injection. The examples here use placeholders.
- NoSQL stores have their own injection risks: filter objects built from user input can contain operators that change the query. Validate and whitelist fields.

## Scalability considerations

- Vertical scaling of one primary goes far, but it has a ceiling. Read replicas scale reads; partitioning or sharding scales writes.
- Partition large tables by time or by tenant so that old data can be dropped cheaply and queries touch fewer pages.
- Shard by a key that appears in most queries. A shard key that is not in the query forces a scatter-gather across every shard.
- Replication lag affects reads. Route read-your-own-write paths to the primary.

## Common mistakes

- **Treating NoSQL as schemaless.** The schema exists in application code; errors appear later and in production.
- **Using a transaction around an external API call.** The transaction holds locks and a connection while the network works.
- **Leaving transactions open.** Idle-in-transaction sessions hold back VACUUM and can block schema changes.
- **Indexing every column.** Each index costs writes and space.
- **Assuming a replica is up to date.** Replicas lag, sometimes by seconds under load.
- **Using `SELECT *` in hot paths.** It fetches unused data and breaks when columns are added.

## Edge cases and failure scenarios

- **Primary failure with asynchronous replication.** The newest commits may be lost on failover. Decide which writes need synchronous replication.
- **Disk full.** The WAL cannot be written and the database stops accepting writes. Alert on disk usage well before it is full.
- **Transaction ID wraparound.** If VACUUM cannot freeze old transaction IDs, PostgreSQL stops accepting writes to protect data. Monitor the age of the oldest unfrozen transaction.
- **Compaction backlog in an LSM store.** Writes continue, but reads slow as files accumulate. Watch the number of files per level.
- **Split brain after failover.** Two primaries accept writes. Fencing (stopping the old primary before promoting a new one) prevents it.

## Debugging and troubleshooting

1. **Find long transactions.** `select pid, now() - xact_start as age, state, query from pg_stat_activity where xact_start is not null order by age desc;` shows the oldest open transaction.
2. **Check bloat and vacuum.** `pg_stat_user_tables` shows `last_autovacuum` and live and dead tuple counts. Statistics are updated asynchronously, so read them over time rather than immediately after a change.
3. **Confirm replication lag.** On the primary, `pg_stat_replication` shows the replay lag for each standby.
4. **Look at the WAL position.** `pg_current_wal_lsn()` on the primary and `pg_last_wal_replay_lsn()` on a standby show how far behind the standby is.
5. **Explain the query.** `EXPLAIN (ANALYZE, BUFFERS)` shows the plan and the pages read. Lesson L009 covers reading it.

## Best practices

- Keep transactions short and free of network calls.
- Put invariants in constraints (`not null`, `check`, foreign keys, unique indexes) so the database enforces them for every client.
- Use parameterised queries and least-privilege roles.
- Pool connections, and set statement and idle-transaction timeouts.
- Plan partitioning and retention before the table is large.
- Test failover and restore procedures, not only backups.

## Frequently asked questions

**Is PostgreSQL a NoSQL database?** It is a relational database with strong JSON support. The distinction matters less than the access patterns and the guarantees you need.

**Do I need sharding?** Not until a single primary, with a good schema and indexes, cannot meet your write rate or storage size. Most products never reach that point.

**What is the difference between a replica and a backup?** A replica follows the primary and copies its mistakes, such as an accidental delete. A backup is a point-in-time copy you can restore to before the mistake.

**Why is my `COUNT(*)` slow?** PostgreSQL must visit visible tuples to count them, because MVCC keeps no global row count. An approximate count from statistics or a maintained counter table is often enough.

## Interview questions

**Q: Explain MVCC to a backend engineer. What does a long-running read transaction cost?**
Readers see a snapshot and never wait for writers, because writers create new tuple versions. Old versions must remain until no snapshot needs them. A long transaction holds back that cleanup, so tables and indexes grow and VACUUM cannot reclaim space.

**Q: B-tree or LSM tree?**
B-trees update in place and give predictable reads, which suits relational OLTP. LSM trees append writes and compact in the background, which suits very high write volumes, at the cost of read checks and compaction work.

**Q: When would you choose a document store over PostgreSQL with JSONB?**
When access is almost always by one key, the data partitions naturally by that key, and you need write scaling that the relational system cannot provide for your workload. Otherwise JSONB keeps transactions, constraints and joins available.

## Practical assignment

1. Run the MVCC demonstration in a local PostgreSQL database. Record `xmin` before and after an update, then run a second session that reads the row before the first session commits. Explain what that session sees.
2. Open a transaction, run an update, and leave it open for five minutes. Use `pg_stat_activity` to find it, then commit or roll back and confirm it disappears.
3. Write a table with an `attributes jsonb` column and two queries: one filtering on a scalar column, one filtering with `@>` on the JSON. Compare their `EXPLAIN` output with and without the GIN index.
4. Read the PostgreSQL WAL introduction and explain, in your own words, why a commit is durable after the WAL flush even though table pages are not yet written.

## Revision notes

- PostgreSQL uses MVCC: updates write new tuple versions; readers keep their snapshot.
- VACUUM reclaims old versions and freezes transaction IDs. Long transactions block it.
- WAL: changes are logged before pages are written; commit means the WAL is on disk.
- B-tree: in-place updates, predictable reads, good for range queries.
- LSM tree: sequential writes, background compaction, read checks across files.
- Replication: async is fast and can lose the newest commits; sync waits for a standby.
- Put invariants in constraints. Keep transactions short. Use least-privilege roles and parameterised queries.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
