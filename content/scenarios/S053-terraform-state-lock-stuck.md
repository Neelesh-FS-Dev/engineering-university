---
id: S053
title: "Terraform apply is blocked by a stale state lock after a laptop lost power"
difficulty: intermediate
module: aws-cloud
scale_assumptions: "Hypothetical: a shared Terraform state in an S3 bucket with a DynamoDB lock table; the engineer's apply was killed mid-run; the team has five engineers and two pipelines. Numbers are for this exercise. Not run against AWS; the behaviour is described from the Terraform documentation."
status: drafted
---

## Problem

An engineer's apply was interrupted when their laptop lost power. Now every plan and apply fails with a lock error. Nobody is sure whether the interrupted apply changed infrastructure.

## Constraints

- Two applies must never run at once against the same state.
- Infrastructure must not be left half-changed.
- The fix must be auditable.

## Naive approach

Force-unlock the state immediately.

## Why it fails

The lock exists to stop concurrent writes. Forcing it removes the protection before knowing whether the earlier run is still running elsewhere, such as a pipeline. A partial apply may also have left resources out of step with the state.

## Possible solutions

1. **Confirm nothing is running.** Check the CI system and ask the engineer. Only then consider the lock stale.
2. **Read the lock info** that Terraform shows (who, when, operation) and compare with the run history.
3. **Force-unlock with the lock ID** after the checks, as the [Terraform state locking documentation](https://developer.hashicorp.com/terraform/language/state/locking) describes.
4. **Plan again** after unlocking. Read the plan before applying, so any drift from the interrupted run is visible.

Use all four in order. The plan step is what turns an unknown state into a known one.

## Recommended architecture

- Applies run only from the pipeline, with a single job per environment.
- Local applies are allowed only for a break-glass role, logged.
- State versioning enabled on the bucket so the previous state can be restored.

## Execution flow

1. The pipeline is idle; the engineer's machine is off; the lock info shows the laptop's run from 40 minutes ago.
2. The team agrees the lock is stale and runs `terraform force-unlock` with the ID.
3. `terraform plan` shows the drift; the team applies the planned changes from the pipeline.

## Trade-offs

- Pipeline-only applies slow down urgent local fixes.
- State versioning uses storage and needs a retention rule.

## Edge cases

- **The interrupted apply created resources** not in the state. Import them, or delete them if they are orphaned, after review.
- **A state file corrupted** by the interruption. Restore the previous version from bucket versioning.

## Failure recovery

- Keep the last known good state version; restore it if the plan shows unexpected deletions.

## Testing strategy

- In a sandbox account, interrupt an apply and confirm the lock behaviour, the plan that follows, and the restore path.

## Interview cross-questions

1. What does a state lock protect against? (Answer: two writers changing the state and the infrastructure at once.)
2. Why plan after a forced unlock? (Answer: the plan shows what differs between the state and reality before any change.)
3. Why not apply from laptops? (Answer: it bypasses review, logging and the single-writer rule.)
