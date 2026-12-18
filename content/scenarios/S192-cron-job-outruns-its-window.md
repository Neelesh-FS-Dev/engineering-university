---
id: S192
title: "The nightly report starts overlapping with the next night's run because it now takes longer than the schedule allows"
difficulty: beginner
module: cicd-observability
scale_assumptions: "Hypothetical: a report job scheduled every 24 hours; it took 40 minutes a year ago and now takes 26 hours as data grew; the scheduler starts a new run regardless of whether the previous one has finished. Numbers are for this exercise."
status: drafted
---

## Problem

The report now takes longer than its interval. Runs overlap, both write the same output, and the database is overloaded by two copies of the job at once.

## Constraints

- Only one run may be active at a time.
- The report must still be produced every day.
- The job's growth must be visible before it becomes a problem.

## Naive approach

Schedule the job more rarely.

## Why it fails

It treats the symptom. The job keeps growing, and the next interval will be exceeded too.

## Possible solutions

1. **Skip a run when the previous one is still active**, so overlap never happens. Most schedulers support a "do not overlap" setting.
2. **Make the job incremental**, processing only data since the last successful run, instead of the whole history.
3. **Measure duration** and alert when a run exceeds a fraction of its interval, so growth is caught early.

Use option 1 immediately and option 2 for the real fix. Option 3 prevents recurrence.

## Recommended architecture

- Single-flight enforcement in the scheduler or a lock.
- Incremental processing with a high-water mark.
- Duration metric and alert at 50 percent of the interval.

## Execution flow

1. The scheduler starts a run; a lock marks it active.
2. The next scheduled start sees the lock and records a skipped run with an alert.
3. The incremental design shortens each run to the time needed for one day's data.

## Trade-offs

- Skipped runs mean a delayed report; the alert tells someone.
- Incremental jobs need correct high-water marks and handling of late data ([Scenario S120](/scenarios/S120)).

## Edge cases

- **A run that never ends** holds the lock forever; a maximum duration with a kill step is needed.
- **Backfills** after a skip must process the missing day exactly once.

## Failure recovery

- The high-water mark allows a catch-up run to process the backlog in one controlled pass.

## Testing strategy

- Start a run that exceeds its interval; assert the next start is skipped and alerted.
- Assert an incremental run processes only data after the mark.

## Interview cross-questions

1. Why do overlapping runs harm? (Answer: they write the same results twice and compete for the same resources.)
2. What is a high-water mark? (Answer: the last point successfully processed, from which the next run continues.)
3. Why alert before the interval is exceeded? (Answer: it gives time to fix the growth before runs start to skip.)
