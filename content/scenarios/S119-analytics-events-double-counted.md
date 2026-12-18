---
id: S119
title: "Product page views are double-counted because the client sends an event on mount and again on route change"
difficulty: intermediate
module: advanced-react
scale_assumptions: "Hypothetical: a single-page app sends a view event for each page; a React effect runs twice in development and sometimes on route updates; daily page views are about 4 million. Numbers are for this exercise."
status: drafted
---

## Problem

Analytics shows page views 30 percent higher than server logs. The client sends a view event inside an effect, and the effect runs again when the route object changes identity, even though the page did not change.

## Constraints

- Each real page view counts once.
- Development double effects must not affect production numbers.
- Events must still be sent reliably when a user leaves.

## Naive approach

Send the event in an effect that depends on the route object.

## Why it fails

The route object is recreated on some updates, so the effect runs again for the same page. Strict mode in development runs effects twice on purpose, which also inflates local numbers.

## Possible solutions

1. **Depend on a primitive**, such as the path string, rather than an object, so the effect runs only when the page changes.
2. **Track the last sent path** in a ref and skip repeats for the same path and navigation ID.
3. **Send from the router's navigation event** rather than from component effects, so one navigation produces one event.

Use option 1 as the basic fix and option 3 for correctness across the app.

## Recommended architecture

- A single analytics hook at the router level, sending one event per navigation.
- Deduplication by navigation ID.
- Development builds tagged so their events go to a separate source.

## Execution flow

1. The user navigates to a product page; the router emits one navigation event with its ID.
2. The analytics layer sends one view event and records the ID.
3. A re-render does not produce a new navigation, so no second event is sent.

## Trade-offs

- Router-level tracking needs integration with the router's events.
- Deduplication by ID needs memory for recent IDs; keep a small window.

## Edge cases

- **Back and forward** navigation is a new view; decide whether it counts, and document it.
- **Reloads** count as new views by most definitions; match the server's rule.

## Failure recovery

- A discrepancy with server logs is checked against the navigation IDs for one day.

## Testing strategy

- Render the page, re-render with an equal path, and assert one event.
- Run the app in strict mode; assert one event per navigation.

## Interview cross-questions

1. Why do effects run twice in development? (Answer: React's strict mode deliberately mounts, unmounts and remounts to surface unsafe effects.)
2. Why depend on primitives? (Answer: object identity changes can trigger effects without a real change.)
3. Why compare with server logs? (Answer: they are an independent count to catch client-side errors.)
