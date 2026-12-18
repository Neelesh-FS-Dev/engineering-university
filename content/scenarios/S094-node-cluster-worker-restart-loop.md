---
id: S094
title: "A Node cluster restarts workers in a tight loop after a bad environment variable"
difficulty: intermediate
module: backend-frameworks
scale_assumptions: "Hypothetical: a Node service runs four workers under a cluster manager that restarts a worker when it exits; a missing database URL makes every worker exit within a second. Numbers are for this exercise."
status: drafted
---

## Problem

After a configuration change, each worker exits immediately, and the manager restarts it at once. The process list fills with restarts, the logs fill with the same error, and CPU spins.

## Constraints

- Restarts must recover from transient failures.
- A permanent configuration failure must stop and alert.
- Logs must stay readable.

## Naive approach

Restart workers forever with no delay.

## Why it fails

A restart loop with no backoff hides the real error in noise and wastes CPU. It also delays the alert, because the process appears to be running.

## Possible solutions

1. **Validate configuration at startup** and exit once with a clear message and a distinct exit code, so the manager does not treat it as a transient failure.
2. **Exponential backoff for restarts**, with a limit on restarts per period, after which the manager stops and alerts.
3. **Health and readiness reporting**, so the orchestrator knows the workers are not serving.

Use option 1 for configuration errors and option 2 for everything else.

## Recommended architecture

- A config module that parses environment variables with a schema and fails with a named error.
- The cluster manager with backoff and a restart budget.
- An alert when the budget is exhausted.

## Execution flow

1. The missing variable is detected at startup; the worker logs the variable name and exits with code 78.
2. The manager sees the distinct code, does not restart the worker in a loop, and raises an alert.
3. After the fix, a deploy starts the workers and they serve.

## Trade-offs

- A strict schema rejects values that a looser reader would accept; document the required variables.
- Restart budgets can stop a service that would have recovered; set them with the expected transient failure rate.

## Edge cases

- **A dependency is down** at startup: that is transient, so the worker retries with backoff rather than exiting for configuration.
- **Secrets missing** should be reported by name without logging their values.

## Failure recovery

- A rollback of the configuration restores service; the alert identifies which variable.

## Testing strategy

- Start the process with a missing variable; assert the exit code and message.
- Simulate repeated transient exits; assert the backoff grows and the budget stops restarts.

## Interview cross-questions

1. Why use an exit code? (Answer: the manager can treat configuration failures differently from transient crashes.)
2. Why back off restarts? (Answer: it gives a dependency time to recover and keeps logs and CPU usable.)
3. Why validate at startup? (Answer: a bad value is found once, with a clear message, instead of failing at the first request.)
