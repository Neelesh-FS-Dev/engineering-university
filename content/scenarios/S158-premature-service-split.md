---
id: S158
title: "A four-person team split its application into eleven services, and every feature now touches five repositories"
difficulty: intermediate
module: system-design
scale_assumptions: "Hypothetical: a team of four engineers; eleven services each with its own database and deployment pipeline; most features change three to five services; releases take a day to coordinate. Numbers are for this exercise."
status: drafted
---

## Problem

The team split the application into services early, for scalability they did not need. Every change crosses several services, coordination dominates, and failures appear between services that used to be function calls.

## Constraints

- The product must keep shipping features.
- The split must be reversible without a rewrite.
- Scaling needs must be measured, not assumed.

## Naive approach

Add more automation to the release process.

## Why it fails

Automation makes coordination faster but does not remove the boundaries that cause it. The cost is in the boundaries.

## Possible solutions

1. **Merge services that always change together** back into one deployable, keeping their code modules separate.
2. **Define boundaries by data ownership and change frequency**, and split only where a real scaling or team need exists.
3. **Modular monolith** with enforced module boundaries inside one deployable, so the option to split later stays open.

Use options 1 and 3 now. Option 2 is the rule for future splits.

## Recommended architecture

- One deployable with modules for each domain and explicit interfaces between them.
- Shared database with separate schemas per module, or one schema with clear ownership.
- Split decisions recorded with the evidence that justified them.

## Execution flow

1. Services that change together are merged into modules.
2. A release becomes one pipeline run with one version.
3. A later split of a module happens only if it has a measured need.

## Trade-offs

- A monolith can grow tangled without discipline; module boundaries and checks keep it clean.
- Some teams will feel they have lost the independence they wanted; the independence was not being used.

## Edge cases

- **Services owned by different teams** may need separate deployments even when small; that is a team-boundary decision, not a technical one.
- **Data stores** already split may need a migration plan to merge.

## Failure recovery

- If a merged module later needs to scale separately, the module boundary makes extraction possible.

## Testing strategy

- Measure the number of cross-service changes per feature before and after.
- Assert module boundaries with a dependency rule in CI.

## Interview cross-questions

1. Why split a system? (Answer: to meet a real scaling, team or fault-isolation need that a single deployable cannot meet.)
2. What is a modular monolith? (Answer: one deployable whose internal modules have enforced boundaries.)
3. What is the cost of premature splitting? (Answer: distributed failure modes, coordination and duplicated infrastructure, paid before any benefit.)
