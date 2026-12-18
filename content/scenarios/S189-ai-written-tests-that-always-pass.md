---
id: S189
title: "Generated tests pass every time because they assert on the code's own output, so a real bug went into production"
difficulty: intermediate
module: agentic-engineering
scale_assumptions: "Hypothetical: an agent wrote 400 tests for a billing module in one session; the tests passed on the first run; a rounding bug was found in production the next month. Numbers are for this exercise."
status: drafted
---

## Problem

The tests were generated alongside the code and pass against it. Several assert values copied from the implementation's output, so a wrong calculation is recorded as the expected result.

## Constraints

- Tests must check behaviour the business defined, not what the code currently does.
- Generated tests must be reviewed like any other code.
- Coverage numbers alone do not show test quality.

## Naive approach

Ask the agent for more tests to raise coverage.

## Why it fails

More tests generated from the same code repeat the same blind spot. Coverage grows while the checks stay weak.

## Possible solutions

1. **Write expected values from the specification**, with examples from the business rules, before the code is generated.
2. **Review each assertion** for independence from the implementation: a test should fail if the rule is broken, not only if the code changes.
3. **Mutation testing** to check whether the tests catch deliberately introduced bugs. Tools such as Stryker and mutmut exist for JavaScript and Python; check the one that fits your stack.
4. **Property-based tests** for invariants such as totals matching lines ([Scenario S105](/scenarios/S105)).

Use options 1 and 3 as the core. Option 2 is the review habit, and option 4 extends it.

## Recommended architecture

- Specification examples in a file that tests read as fixtures.
- Mutation testing in CI on the billing module.
- A rule that generated tests need human review of their expected values.

## Execution flow

1. The business examples define expected totals, including the rounding cases.
2. The tests compare the code's output with those examples; the rounding test fails.
3. Mutation testing shows which logic the tests do not catch, and new tests cover it.

## Trade-offs

- Specification-first work takes time up front.
- Mutation testing is slow; run it on changed modules.

## Edge cases

- **Snapshot tests** record whatever the code produced; they need review when updated.
- **Tests written after a bug** should assert the correct value, not the buggy one.

## Failure recovery

- A bug that slipped through adds a regression test with the business's expected value and a note on which assertion was wrong.

## Testing strategy

- Introduce a rounding bug on purpose; assert at least one test fails.
- Run mutation testing on the billing module; assert the survivors are reviewed.

## Interview cross-questions

1. Why is coverage not enough? (Answer: a test can run every line and assert nothing useful.)
2. What does mutation testing measure? (Answer: whether the tests fail when the code is deliberately broken.)
3. Where should expected values come from? (Answer: the specification and business examples, not the code's output.)
