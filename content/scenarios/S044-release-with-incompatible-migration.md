---
id: S044
title: "A migration drops a column the previous version still reads, and rollback fails"
difficulty: advanced
module: cicd-observability
scale_assumptions: "Hypothetical: a service with rolling deploys across 12 instances; a migration removes a column; the rollout takes 15 minutes; rollback is needed after 5 minutes. Numbers are for this exercise."
status: drafted
---

## Problem

A release renames a column in one step, with the migration and the new code deployed together. Half the instances still run the old code, which reads the removed column and fails. Rolling back the code does not help because the column is gone.

## Constraints

- Any two adjacent versions must work with the same database schema.
- Rollback must be possible at any point during a rollout.
- Migrations must not lock large tables for long.

## Naive approach

Ship the migration and the code in one release.

## Why it fails

During a rolling deploy, two versions run at once. A change that removes or renames something the old version uses breaks the old version, and a rollback of the new code only returns to a version that cannot read the new schema.

## Possible solutions

1. **Expand, migrate, contract.** Add the new column first and write to both. Move readers to the new column. Remove the old column only in a later release, after no running version reads it ([Martin Fowler's parallel change](https://martinfowler.com/bliki/ParallelChange.html)).
2. **Backward-compatible migrations only** in the release pipeline, with a check that rejects drops and renames in the same release.
3. **Feature flags** to switch readers to the new column once every instance runs the new code.

Use option 1 with option 2 enforced in CI. Option 3 controls the final switch.

## Recommended architecture

- Migration check in CI that flags destructive statements.
- Three releases for a rename: add and dual-write; switch reads; drop.
- Rollback tested in staging at each step.

## Execution flow

1. Release 1 adds `display_name` and writes both columns; readers still use `name`.
2. Release 2 switches readers to `display_name` behind a flag.
3. Release 3 drops `name` once no version reads it.

## Trade-offs

- Three releases are slower than one, but each is safe to roll back.
- Dual writes need a backfill job and a check that both columns agree.

## Edge cases

- **A long backfill** holds locks; batch it, as in [Scenario S018](/scenarios/S018).
- **Scheduled jobs** running old code during the switch; include them in the version check.

## Failure recovery

- If a rollback is needed mid-rollout, the old code still works because the column is still there.

## Testing strategy

- Run the old and new versions against the same migrated schema in CI, and assert both pass their tests.
- Run the rollback path in staging after each release.

## Interview cross-questions

1. Why can't rollback fix this? (Answer: rollback restores old code, which needs the column the migration removed.)
2. What does "expand, migrate, contract" mean? (Answer: add the new shape, move users to it, then remove the old shape.)
3. How do you know no version reads the old column? (Answer: the rollout is complete, and the old code is no longer deployed or running anywhere, including jobs.)
