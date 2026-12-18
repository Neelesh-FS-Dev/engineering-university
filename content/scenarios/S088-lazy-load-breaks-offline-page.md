---
id: S088
title: "A lazily loaded module fails on a flaky connection and the whole page goes blank"
difficulty: intermediate
module: advanced-react
scale_assumptions: "Hypothetical: a dashboard lazy-loads eight route bundles; about 2 percent of chunk requests fail on mobile networks; the page shows nothing when any chunk fails. Numbers are for this exercise."
status: drafted
---

## Problem

Code splitting makes first load fast, but a chunk request that fails leaves the page blank. Users cannot tell whether to refresh, and the error is not reported.

## Constraints

- A failed chunk must not blank the whole page.
- Retries must be bounded and must not loop.
- The user must see a clear action.

## Naive approach

Wrap the lazy import in a bare `Suspense` boundary and hope it loads.

## Why it fails

`Suspense` handles waiting, not failure. A rejected import propagates to the nearest error boundary, and without one the whole tree unmounts.

## Possible solutions

1. **Error boundary around each lazy route**, showing a message with a retry action in place of the failed route only.
2. **Retry the import** a limited number of times with a short delay before showing the error.
3. **Report the failure** to the monitoring system with the chunk name, so repeated failures are visible.

Use all three. The boundary limits the damage, the bounded retry handles transient failures, and the report shows the rate.

## Recommended architecture

- A route-level error boundary with a retry button.
- A `loadWithRetry` wrapper around `import()` with two attempts.
- Chunk failures logged with the route and the network state.

## Execution flow

1. The user opens the reports route; its chunk fails once.
2. The wrapper retries after a short delay and succeeds.
3. If it fails again, the boundary shows "This page could not load" with a retry button, and the navigation menu still works.

## Trade-offs

- Retries add delay before the error shows; keep the total short.
- Error boundaries catch rendering errors, not every failure; check each boundary's scope.

## Edge cases

- **A chunk missing after a deploy**, covered by the stale-asset handling in [Scenario S055](/scenarios/S055).
- **Offline state** should show an offline message rather than a retry that will fail.

## Failure recovery

- A repeated failure from many users points to a deploy or CDN problem; the report makes that visible.

## Testing strategy

- Mock a chunk import to reject once; assert the page renders after retry.
- Mock it to reject twice; assert the boundary message appears and the menu still responds.

## Interview cross-questions

1. What does Suspense not do? (Answer: it does not handle a rejected promise; that goes to an error boundary.)
2. Why limit retries? (Answer: an unbounded loop wastes bandwidth and never shows the user the problem.)
3. Why scope the boundary to a route? (Answer: one broken chunk should not take down unrelated parts of the page.)
