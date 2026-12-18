---
id: S116
title: "The team ignores CI failures because a flaky test fails one run in five, and a real regression slips through"
difficulty: intermediate
module: cicd-observability
scale_assumptions: "Hypothetical: a suite of 1,800 tests; one test fails randomly about 20 percent of runs; engineers rerun the pipeline until it passes; a real regression in payments was merged during a rerun. Numbers are for this exercise."
status: drafted
---

## Problem

The team reruns failing pipelines by habit. A real failure in a payment test appeared once among several reruns and was dismissed as flakiness. The regression reached production.

## Constraints

- Flaky tests must be found and fixed, not ignored.
- A genuine failure must never be dismissed without evidence.
- The team needs fast feedback without losing trust in the suite.

## Naive approach

Rerun failed jobs automatically until they pass.

## Why it fails

Automatic reruns hide the signal. A real regression that fails only sometimes looks the same as a flaky test, and the suite stops meaning anything.

## Possible solutions

1. **Quarantine flaky tests** with an owner and a deadline. They run and report separately, but do not block merges until fixed.
2. **Record failure history per test**, so a test that fails repeatedly on the same code is flagged with its frequency.
3. **Require investigation** before a rerun for tests outside the quarantine, with the failure output recorded.
4. **Fix the root causes**: shared state, timing, and dependencies on external services; the [Google testing blog's flaky test notes](https://testing.googleblog.com/) are a useful source on the common causes.

Use 1 and 2 to keep the signal, 3 as the habit, and 4 as the work.

## Recommended architecture

- Test results stored with commit, job, and outcome.
- A quarantine list in the repository, with owner and expiry, enforced by CI.
- Dashboard of the tests that fail most often.

## Execution flow

1. A test fails; the history shows it failed on this commit and on two earlier commits that passed.
2. It is investigated; if flaky, it moves to quarantine with an owner.
3. A test not in quarantine that fails is treated as a real failure until shown otherwise.

## Trade-offs

- Quarantine can hide real problems if nobody owns it; expiry and review keep it honest.
- Recording history adds storage and some work to the pipeline.

## Edge cases

- **Failures only on CI** may be environment problems; the environment is part of the test.
- **Tests that depend on time** need injected clocks, as in [Scenario S046](/scenarios/S046).

## Failure recovery

- A regression found after a rerun is traced by commit history; the test is restored from quarantine as a blocking test.

## Testing strategy

- Run the suite fifty times on one commit and report each test's failure rate; assert quarantine includes only tests above a threshold.
- Assert a quarantined test that passes for thirty days can leave quarantine.

## Interview cross-questions

1. Why is automatic rerunning harmful? (Answer: it converts real failures into passes without evidence.)
2. What does quarantine do? (Answer: it reports a flaky test without letting it block merges, while keeping it visible.)
3. What is the usual cause of flakiness? (Answer: shared state, timing, and dependence on external systems.)
