---
id: S174
title: "A shared Terraform module update changes a resource name, and every service that uses it plans to destroy its database"
difficulty: advanced
module: aws-cloud
scale_assumptions: "Hypothetical: a shared module used by 14 stacks; version 3 renames an internal resource, which changes its address in state; the plan for each stack shows a destroy and create for a database. Numbers are for this exercise. Not run against AWS; behaviour is described from Terraform's documented state addressing."
status: drafted
---

## Problem

A module update renamed an internal resource. Terraform sees the old address removed and a new one created, so every stack that upgrades plans to destroy and recreate a production database.

## Constraints

- Upgrades must never delete stateful resources by accident.
- Consumers must be able to adopt the change at their own pace.
- The rename must be possible without recreation.

## Naive approach

Upgrade all consumers in one release.

## Why it fails

Each consumer plans the destruction the same way. Applying the plan without reading it removes the database. The plan output is the warning, and it was ignored.

## Possible solutions

1. **Use `moved` blocks** in the module, which tell Terraform that the old address now refers to the new one, so the state is updated without recreating the resource. The [Terraform documentation on moved blocks](https://developer.hashicorp.com/terraform/language/moved) describes the syntax.
2. **Protect stateful resources** with `prevent_destroy` and review every plan that includes a destroy of a database.
3. **Stage consumer upgrades** one stack at a time, with a plan review before each apply.

Use option 1 in the module release, option 2 as a guard, and option 3 as the rollout process.

## Recommended architecture

- Module releases include `moved` blocks for every renamed address.
- Stateful resources marked `prevent_destroy`.
- CI fails when a plan includes a destroy of a protected resource.

## Execution flow

1. The module version with the `moved` block is published.
2. A consumer upgrades; its plan shows a move instead of destroy and create.
3. The apply updates the state; the database is untouched.

## Trade-offs

- `moved` blocks must be kept until every consumer has upgraded, then removed in a later release.
- `prevent_destroy` blocks legitimate replacement until the guard is removed deliberately.

## Edge cases

- **Consumers pinned to old versions** keep the old address; they upgrade in their own time.
- **Renames across modules** need `moved` blocks in the calling configuration too.

## Failure recovery

- If a destroy was applied, restore the database from backup and rebuild state with the import process.

## Testing strategy

- Run a plan for a consumer with the new module in a sandbox; assert no destroy of stateful resources.
- Assert CI fails when a plan includes a destroy of a protected resource.

## Interview cross-questions

1. Why does a rename look like a destroy? (Answer: Terraform identifies resources by address, so a new address is a new resource unless told otherwise.)
2. What does a `moved` block do? (Answer: it maps the old address to the new one in state, so nothing is recreated.)
3. Why read every plan? (Answer: the plan is the only place such a change is visible before it happens.)
