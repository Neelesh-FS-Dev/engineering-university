---
id: S135
title: "An engineer changed a security group in the console, and the next Terraform apply silently reverted it and broke a service"
difficulty: intermediate
module: aws-cloud
scale_assumptions: "Hypothetical: infrastructure managed by Terraform; a manual console change opened a port for a debugging session and was not recorded; the next apply removes it during a release. Numbers are for this exercise. Not run against AWS; behaviour is described from Terraform's documented plan and apply model."
status: drafted
---

## Problem

A manual change made during an incident was not written into the code. The next apply restored the old configuration, which removed access that a service depended on. The service failed during the release.

## Constraints

- Infrastructure must match the code.
- Emergency changes must still be possible.
- Drift must be visible before it causes an outage.

## Naive approach

Ban console changes by policy.

## Why it fails

Policy alone does not stop changes made under pressure, and an emergency with no path to change code will be handled by hand again.

## Possible solutions

1. **Detect drift on a schedule** with a plan that runs without applying, and alert on differences.
2. **Make emergency changes through code** with a fast review path, so the record exists.
3. **Restrict console write access** to a break-glass role that logs its use and requires a follow-up change.
4. **Review the plan** before every apply; a planned deletion of an in-use rule is a stop signal.

Use all four. Detection and the plan review catch drift, the code path makes emergencies recordable, and the restricted role makes manual change visible.

## Recommended architecture

- Scheduled plan in CI, with alerts on any change.
- Break-glass role with audit logging and a required follow-up pull request.
- Plan output reviewed for deletions of rules that services use.

## Execution flow

1. The engineer makes an emergency change under the break-glass role; the audit log records it.
2. The scheduled plan shows the drift; the team opens a change to codify it.
3. The codified change is applied, and the plan shows no further difference.

## Trade-offs

- Restricting console access slows some debugging; read-only access covers most investigation.
- Scheduled plans cost time and need state access.

## Edge cases

- **Resources created outside Terraform** are not in the state at all; find them with inventory tools, not only plans.
- **Automatic reversion** is the danger; some teams use `ignore_changes` for specific fields, which needs a documented reason.

## Failure recovery

- If an apply removed a needed rule, restore it from the codified change and re-apply, after reviewing the plan.

## Testing strategy

- Make a console change in a sandbox; assert the scheduled plan reports it.
- Assert a plan that deletes a rule in use is flagged for review.

## Interview cross-questions

1. What is drift? (Answer: the difference between what the code describes and what exists.)
2. Why is a plan before apply important? (Answer: it shows what will change before it happens.)
3. What should an emergency change leave behind? (Answer: an audit record and a code change that brings the code back in step.)
