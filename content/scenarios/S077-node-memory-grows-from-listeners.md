---
id: S077
title: "A Node process's memory grows steadily because each request adds an event listener that is never removed"
difficulty: intermediate
module: backend-frameworks
scale_assumptions: "Hypothetical: a long-lived process handles 400 requests per second; each request subscribes to a shared emitter for its duration; the process grows by about 2 MB per hour until restart. Numbers are for this exercise."
status: drafted
---

## Problem

Memory climbs for a day, and the process is restarted by its orchestrator every evening. A warning about too many listeners appears in the logs. Each request subscribes to a shared event emitter and never unsubscribes on some error paths.

## Constraints

- Memory must stay flat under steady load.
- Requests on error paths must still clean up.
- The fix should not require changing the emitter's API.

## Naive approach

Raise the emitter's maximum listener count to silence the warning.

## Why it fails

The warning is correct: listeners are accumulating. Raising the limit only moves the point at which the memory grows past the limit, and each listener keeps its request's objects alive.

## Possible solutions

1. **Remove the listener in a `finally` block** so every path, including errors, unsubscribes.
2. **Use a scoped subscription helper** that returns a cleanup function, called in the same place the subscription is made.
3. **Use a single listener** that dispatches to per-request handlers in a map keyed by request ID, removed when the request ends.

Use option 1 as the basic fix and option 2 as the habit. Option 3 is worth it when the emitter fires very often.

## Recommended architecture

- A helper `subscribeFor(emitter, event, handler)` that returns an unsubscribe function.
- Request handlers wrap their subscriptions in try/finally.
- A heap snapshot comparison in staging as a regression check.

## Execution flow

1. A request subscribes to the status event and receives updates.
2. The request completes or fails; the finally block removes the listener.
3. The listener count stays flat under steady load.

## Trade-offs

- A scoped helper adds a small abstraction; it earns its place if more than a few call sites exist.
- A single dispatcher adds lookup work per event.

## Edge cases

- **Streams** that close without an error event still need a close handler to unsubscribe.
- **Timers** scheduled per request are a similar leak; clear them in the same cleanup.

## Failure recovery

- A process restart is the mitigation during an incident, not the fix; record the heap growth as the evidence.

## Testing strategy

- Run 10,000 requests, including failing ones, and assert the listener count returns to its starting value.
- Compare heap snapshots before and after a load run in a staging environment.

## Interview cross-questions

1. Why does a listener keep memory alive? (Answer: the emitter holds a reference to the handler, which holds the request's objects.)
2. Why not raise the limit? (Answer: it hides growth; the process still leaks, just later.)
3. What does `finally` guarantee here? (Answer: cleanup runs whether the request succeeds, fails or throws.)
