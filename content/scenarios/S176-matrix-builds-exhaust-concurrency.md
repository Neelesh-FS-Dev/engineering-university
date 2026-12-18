---
id: S176
title: "A build matrix with forty combinations blocks every other project's CI jobs for an hour"
difficulty: beginner
module: cicd-observability
scale_assumptions: "Hypothetical: a shared CI account with a concurrency limit of 20 jobs; a matrix of 40 combinations starts at once for every commit; other teams' jobs queue behind it. Numbers are for this exercise."
status: drafted
---

## Problem

One project's test matrix runs forty jobs at once, exhausting the shared concurrency limit. Other teams wait an hour for their builds to start.

## Constraints

- Every combination must still run before release.
- Other teams' builds must not be starved.
- Feedback for the change should arrive quickly.

## Naive approach

Run the matrix only on the main branch.

## Why it fails

Pull requests then go unchecked for combinations that matter. The problem moves to the merge step, where it is harder to fix.

## Possible solutions

1. **Run a reduced matrix on pull requests** covering the most important combinations, and the full matrix on the main branch.
2. **Limit parallelism** for the matrix with a maximum concurrent job count, so one run cannot take the whole pool.
3. **Use separate concurrency groups** per team or project, so the pool is shared fairly.

Use options 1 and 2 together. Option 3 is a platform decision that prevents recurrence across teams.

## Recommended architecture

- Pull request matrix with the three most important combinations.
- Full matrix nightly and on the main branch.
- Concurrency caps on every matrix job.

## Execution flow

1. A pull request runs the reduced matrix; the job count stays within the cap.
2. The merge runs the full matrix within the cap, with queued jobs waiting their turn.
3. Other teams' jobs get a share of the pool.

## Trade-offs

- A reduced matrix can miss a failure in an uncovered combination, which the full run catches later.
- Caps lengthen the full run; the schedule must allow for it.

## Edge cases

- **Shared caches** across matrix jobs can contend; check the cache hit rate with the full matrix.
- **Flaky combinations** need the same handling as other flaky tests ([Scenario S116](/scenarios/S116)).

## Failure recovery

- A combination that fails only on the full run is added to the pull request matrix.

## Testing strategy

- Run the pipeline with the cap set; assert no more than the cap run at once.
- Assert the full matrix still covers every combination on the main branch.

## Interview cross-questions

1. Why not run everything on every pull request? (Answer: the cost and queueing affect everyone sharing the pool.)
2. What does a concurrency cap do? (Answer: it limits how many jobs one run can occupy at a time.)
3. What is the risk of a reduced matrix? (Answer: uncovered combinations can fail later, so the full run must still happen.)
