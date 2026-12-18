---
id: S100
title: "A data migration between two stores stopped halfway, and the two stores now disagree about 40,000 records"
difficulty: advanced
module: microservices-events
scale_assumptions: "Hypothetical: customer records move from a legacy database to a new service; 400,000 records; the migration job stopped after 360,000 due to a deploy; both systems accept writes during the migration. Numbers are for this exercise."
status: drafted
---

## Problem

Some records exist in both systems with different values, and some exist only in the old one. Both systems accept writes, so the migration cannot simply be rerun from the start without risk of overwriting newer changes.

## Constraints

- No record may be lost.
- Newer writes must win over migrated copies.
- The migration must be resumable and verifiable.

## Naive approach

Rerun the migration from the beginning, overwriting the new store.

## Why it fails

A full rerun overwrites changes made in the new store after the first run. It can also reintroduce values the business has since changed in the old store.

## Possible solutions

1. **Track ownership per record** during the transition: each record is marked as owned by the old or the new system, and writes go to the owner.
2. **Versioned comparison.** Each record has an updated-at value; the migration copies only where the source is newer than the target, and never overwrites a newer target.
3. **Change data capture** from the old store, so changes after the snapshot are streamed to the new one ([Lesson L013](/learn/microservices-events/microservices-sagas-and-the-outbox) covers the outbox pattern that makes such streams reliable).
4. **A verification job** that compares counts and checksums per batch, and lists differences for review.

Use options 2 and 4 for the migration, option 3 to keep the stores in step while both accept writes, and option 1 to end dual writing safely.

## Recommended architecture

- Migration in batches by key, each batch recording its last key.
- Newer-wins rule with the updated-at value.
- A dashboard of records only in one system and records that differ.

## Execution flow

1. The job resumes from the last recorded key and copies only newer source records.
2. Change capture keeps new writes flowing to the new store in order.
3. The verifier lists differences; each is resolved by the owner rule, then the old store is set read-only.

## Trade-offs

- Newer-wins depends on clocks; use a database-assigned version where possible.
- Dual running needs careful ownership to avoid write loops between systems.

## Edge cases

- **Deletes** must propagate; a deleted record in the old store must not be resurrected by the migration.
- **Records created in the new store** must not be copied back to the old one unless the design says so.

## Failure recovery

- The batch checkpoint means a crash resumes at the last committed batch; the verifier catches anything the checkpoint missed.

## Testing strategy

- Run the migration, stop it at random points, resume it, and assert the final verification report is empty.
- Change a record in the new store during migration and assert the migration does not overwrite it.

## Interview cross-questions

1. Why is a full rerun dangerous? (Answer: it overwrites changes made since the first run.)
2. What is change data capture for? (Answer: keeping the new store in step with the old one as changes happen.)
3. Why verify with checksums? (Answer: counts can match while values differ.)
