---
id: S120
title: "A nightly job processes yesterday's orders twice on the day the clocks change"
difficulty: intermediate
module: cicd-observability
scale_assumptions: "Hypothetical: a nightly batch runs at 01:30 local time for the previous calendar day; on the autumn clock change, 01:30 occurs twice; the job's window is computed from local time. Numbers are for this exercise."
status: drafted
---

## Problem

On the night clocks go back, the job runs at 01:30, then again when the clock reaches 01:30 a second time. Both runs process the previous day's orders, and some are charged twice in an invoicing step.

## Constraints

- Each day's batch must run exactly once.
- The schedule must still run at a sensible local time.
- Other jobs with the same issue must be found.

## Naive approach

Schedule the job for 02:30 instead.

## Why it fails

The hour 01:30 still occurs twice on some dates in some zones, and other jobs scheduled inside the repeated hour will still double up. Moving one job hides the rule.

## Possible solutions

1. **Schedule in UTC** and compute the business day from the zone when the job runs, so the schedule does not repeat.
2. **Run idempotently per day**, recording each completed day and skipping days already done ([Scenario S048](/scenarios/S048)).
3. **Avoid local-time schedules** for work that is not user-facing.

Use options 1 and 2 together. Option 2 protects against any other trigger, such as a manual rerun.

## Recommended architecture

- Scheduler in UTC; the job computes the local business day for its window.
- A table of completed batch days with a unique key on the day.
- Alerts when a day is processed twice or not at all.

## Execution flow

1. The scheduler fires at a fixed UTC time.
2. The job computes yesterday's business day in the zone and checks the completed table.
3. If the day is already done, the job exits; otherwise it runs and records completion.

## Trade-offs

- A UTC schedule may run at an inconvenient local hour; that is usually acceptable for batch work.
- A completed-days table needs maintenance and retention rules.

## Edge cases

- **Zones with half-hour or 45-minute offsets** need the same care.
- **A job that fails halfway** on a repeated hour must resume from its checkpoint, not restart from scratch.

## Failure recovery

- A duplicated run is compensated with the reconciliation process; the day key prevents repeats.

## Testing strategy

- Simulate the clock change with an injected clock; assert the job runs once for the day.
- Assert a manual rerun for a completed day does nothing.

## Interview cross-questions

1. Why does 01:30 happen twice? (Answer: the clock moves back one hour, so the local hour repeats.)
2. Why schedule in UTC? (Answer: UTC has no repeated hour, so the schedule is unambiguous.)
3. Why record completed days? (Answer: any trigger, including a manual one, then cannot repeat the work.)
