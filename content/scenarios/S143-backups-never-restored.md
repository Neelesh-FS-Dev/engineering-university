---
id: S143
title: "The database is backed up every night, but the first restore attempt during an incident fails"
difficulty: intermediate
module: databases
scale_assumptions: "Hypothetical: a 2 TB production database with nightly snapshots and continuous write-ahead log archiving; the last restore test was 18 months ago; the recovery time objective is one hour. Numbers are for this exercise."
status: drafted
---

## Problem

After data was corrupted by a bad migration, the team restores the last backup. The restore takes eleven hours, the archive is missing a segment, and the team cannot reach a consistent point in time.

## Constraints

- Recovery must meet the target time objective.
- Data loss must be bounded by the recovery point objective.
- Restore must be rehearsed, not assumed.

## Naive approach

Trust that the backup job succeeded because it reports success.

## Why it fails

A job reporting success only shows that it ran. Whether the data can be restored, how long it takes, and whether the archive is complete are separate facts.

## Possible solutions

1. **Scheduled restore tests** into a separate environment, measuring time and verifying data with checks.
2. **Continuous archive verification**, checking that log segments form an unbroken sequence and that the restore reaches a target time.
3. **Point-in-time recovery** with continuous archiving, so the team can restore to just before a bad change.
4. **A written runbook** with the steps, the owner, and the expected time for each stage.

Use all four. Testing proves the backup works, verification catches gaps early, point-in-time recovery bounds data loss, and the runbook makes the steps repeatable under pressure.

## Recommended architecture

- Monthly full restore to a staging environment, with row counts and checksums compared to production.
- Archive gap alerts from the continuous archiving process.
- Recovery target time measured and recorded after each test.

## Execution flow

1. The restore test runs on a schedule and restores the latest backup plus archived logs.
2. Checks compare counts and sample checksums with production at the same point.
3. The measured time is compared with the target, and gaps raise alerts.

## Trade-offs

- Restore tests need storage and compute; schedule them and reuse the environment.
- Point-in-time recovery needs the archive to be complete; monitor it continuously.

## Edge cases

- **Encryption keys** must be available during an incident; test that too.
- **Backups of other systems** that the database depends on must match the same point in time.

## Failure recovery

- A failed archive segment is found by verification before an incident, not during one.

## Testing strategy

- A scheduled restore job that fails the build when the time or verification exceeds its target.
- Assert the archive has no gaps across the retention window.

## Interview cross-questions

1. Why is a backup not proof of recovery? (Answer: only a restore shows the data can be read, in the time available.)
2. What is a recovery point objective? (Answer: the maximum acceptable data loss, measured in time.)
3. Why is point-in-time recovery useful here? (Answer: it restores to just before the bad migration, not to the last nightly snapshot.)
