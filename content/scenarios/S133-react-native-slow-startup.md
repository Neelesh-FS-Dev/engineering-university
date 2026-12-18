---
id: S133
title: "The app takes six seconds to show its first screen on mid-range Android phones"
difficulty: intermediate
module: react-native
scale_assumptions: "Hypothetical: a React Native app with a 9 MB JavaScript bundle loaded at startup; the first screen needs data from three services; target is a first screen in under two seconds. Numbers are for this exercise."
status: drafted
---

## Problem

Users on mid-range Android devices wait six seconds for the first usable screen. Profiling shows the bundle parse, module initialisation of unused features, and three sequential network calls before anything renders.

## Constraints

- The first screen must not depend on code it does not use.
- Data for the first screen must arrive quickly.
- Behaviour on the most common devices must be measured, not only on developer hardware.

## Naive approach

Add a splash screen.

## Why it fails

A splash hides the delay without reducing it. Users still wait, and the app appears to hang.

## Possible solutions

1. **Split code by route** so the startup bundle holds only the first screen and shared code. Load other screens when they are needed.
2. **Defer module initialisation** for features not used at startup, so they are set up on first use.
3. **Parallelise startup requests** and render with cached data while fresh data loads.
4. **Measure on real devices** in release builds with the performance tools the platform provides, and track the start time as a metric.

Use all four, starting with measurement so the biggest cost is fixed first.

## Recommended architecture

- Startup bundle limited to the initial route and its dependencies.
- Cached last-known data rendered first, refreshed in the background ([Project P07](/projects/P07)).
- Startup budget checked in CI with the bundle size.

## Execution flow

1. The app starts with the small bundle; the first screen renders from cache within a second.
2. Fresh data loads in parallel and updates the screen when it arrives.
3. Other screens load when the user navigates to them.

## Trade-offs

- Cached data can be stale; show the time of the last update.
- Lazy loading adds a short delay on first navigation to each screen.

## Edge cases

- **Cold start versus warm start** have different costs; measure both.
- **Logged-out users** need the sign-in screen first; keep that path small too.

## Failure recovery

- If the cache is empty and the network fails, the screen shows a clear retry state rather than a blank page.

## Testing strategy

- Measure start time on a reference mid-range device in release mode, and assert it stays under the budget.
- Assert the startup bundle size stays under its limit in CI.

## Interview cross-questions

1. Why measure on real devices? (Answer: developer machines are faster, and the problem is on slower hardware.)
2. What does a splash screen hide? (Answer: the wait; it does not shorten it.)
3. Why render cached data first? (Answer: it puts something useful on screen while fresh data loads.)
