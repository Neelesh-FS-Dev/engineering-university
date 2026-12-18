---
id: S060
title: "The CI pipeline takes 48 minutes, so engineers batch changes and releases get riskier"
difficulty: intermediate
module: cicd-observability
scale_assumptions: "Hypothetical: a monorepo with 12 services; every change runs the full test suite (about 35 minutes) and a full image build (about 13 minutes); the team merges about 40 times a day. Numbers are for this exercise."
status: drafted
---

## Problem

Because each merge takes almost an hour, engineers batch several changes into one merge. Each batch is larger and harder to roll back. The pipeline is the bottleneck for both speed and safety.

## Constraints

- Tests must still catch regressions before merge.
- The time to feedback should be under 10 minutes for most changes.
- The fix must not reduce coverage for changed code.

## Naive approach

Buy bigger CI runners.

## Why it fails

Bigger runners speed up work that is done for every change, including services the change does not touch. Cost rises and the batching problem remains if the time is still long.

## Possible solutions

1. **Affected-only builds and tests.** Compute which services depend on the changed files and run only those, using the dependency graph of the monorepo.
2. **Caching** of dependencies and build outputs keyed by content hash.
3. **Split the suite**: fast unit tests on every change, slower integration and end-to-end tests on a schedule or before release.
4. **Parallelise** test shards across runners.

Use options 1 and 2 for the largest gains, 3 to keep feedback fast, and 4 last.

## Recommended architecture

- Dependency graph computed from the monorepo's workspace configuration.
- Build cache keyed by source hash.
- Required checks: fast tests on every pull request; the full suite on the main branch after merge, with automatic reverts for failures.

## Execution flow

1. A change to one service runs its tests and its dependents' tests only.
2. The build reuses cached layers for unchanged services.
3. The full suite runs after merge and blocks the next release if it fails.

## Trade-offs

- An incorrect dependency graph skips a needed test; the nightly full run catches it, but later.
- Separating suites means some failures appear after merge.

## Edge cases

- **Shared libraries** change every dependent; the graph must include them.
- **Flaky tests** are more visible with smaller suites; quarantine them with an owner.

## Failure recovery

- A failing post-merge suite triggers an automatic revert or a stop on the release train.

## Testing strategy

- Measure pipeline time before and after on the same set of 50 recent changes.
- Verify the graph by changing a shared file and asserting all dependents run.

## Interview cross-questions

1. Why is affected-only testing safe? (Answer: only if the dependency graph is complete; a missing edge hides a failure.)
2. Why cache by content hash? (Answer: the cache is valid whenever the inputs match, regardless of when they were built.)
3. Why does pipeline speed affect safety? (Answer: slow feedback makes engineers batch changes, and larger batches are harder to test and roll back.)
