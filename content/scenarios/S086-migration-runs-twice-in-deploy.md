---
id: S086
title: "A migration that adds a column fails on the second run because two instances applied it at once"
difficulty: intermediate
module: databases
scale_assumptions: "Hypothetical: a service with four instances, each running pending migrations at startup; a migration adds a column and an index on a 50 million row table. Numbers are for this exercise."
status: drafted
---

## Problem

Four instances start together. Each tries to run the same migration at startup. One succeeds; the others fail with a duplicate column error and crash, so the deploy is marked failed even though the schema is correct.

## Constraints

- Migrations must run exactly once per change.
- A failed deploy must not leave a half-applied schema.
- Startup must not block traffic for long on a large table.

## Naive approach

Each instance runs pending migrations at startup.

## Why it fails

Migrations are not coordinated, and most DDL is not idempotent. The first instance changes the schema, and the others see a state they did not expect.

## Possible solutions

1. **Run migrations as a separate step** in the pipeline, before the new version starts, with a single runner.
2. **Acquire a migration lock** in the database, so only one instance runs them; the others wait and then find nothing pending.
3. **Write idempotent DDL** where possible, such as `ADD COLUMN IF NOT EXISTS`, as a safety net.
4. **Build large indexes concurrently** so the table stays available; `CREATE INDEX CONCURRENTLY` cannot run inside a transaction block.

Use option 1 as the process and option 2 as protection if startup migrations remain. Option 4 applies to the index on the large table.

## Recommended architecture

- Migration job runs once per release with a lock and a status table.
- Instances check that the expected schema version exists at startup and refuse to start otherwise.
- Index builds are separate, concurrent migrations.

## Execution flow

1. The pipeline runs the migration job; it takes the lock and applies pending changes.
2. The job records the schema version; instances start and check it.
3. The large index is built concurrently in a later step, without blocking writes.

## Trade-offs

- A separate migration step adds a pipeline stage and a rollback question for each release.
- Concurrent index builds are slower and can fail, leaving an invalid index that must be dropped.

## Edge cases

- **A migration that fails partway** leaves some DDL applied if it is not transactional; design each migration to be recoverable.
- **Instances started during the migration** must wait or refuse traffic.

## Failure recovery

- A failed concurrent index build leaves an invalid index; drop it and rebuild.

## Testing strategy

- Start four instances against one database with a pending migration; assert exactly one applies it and all four start.
- Assert the schema version check refuses to start an instance with an old schema.

## Interview cross-questions

1. Why do startup migrations race? (Answer: several instances start at once and each decides the migration is pending.)
2. Why use an advisory lock? (Answer: it serialises the migration across processes without a schema change.)
3. Why not transactional DDL everywhere? (Answer: some operations, such as concurrent index builds, cannot run in a transaction.)
