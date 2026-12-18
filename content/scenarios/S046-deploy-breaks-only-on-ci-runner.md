---
id: S046
title: "Tests pass on every laptop and fail on the CI runner with a timezone error"
difficulty: intermediate
module: cicd-observability
scale_assumptions: "Hypothetical: a team of 12 developers on macOS and Linux; CI runs in UTC; the failing test compares a date formatted in local time with a fixed expected string. Numbers are for this exercise."
status: drafted
---

## Problem

A date test passes locally and fails in CI. The developers work in Europe and CI runs in UTC, so a timestamp near midnight formats as the previous day in CI.

## Constraints

- Tests must give the same result everywhere.
- Production behaviour must be correct for users in every timezone.

## Naive approach

Set `TZ=UTC` in the CI configuration and move on.

## Why it fails

It hides the problem for one environment only. The code still depends on the machine's timezone, which production and other developers do not share. Users in other timezones see the wrong day too.

## Possible solutions

1. **Make the code take a time zone explicitly** and test with fixed inputs, so the result does not depend on the environment.
2. **Inject the clock** so tests supply the instant and the zone, as the rate limiter does with its `now` function ([Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting)).
3. **Run tests in several zones** in CI (for example UTC and a zone with a half-hour offset), so environment dependence is caught.

Use options 1 and 2 for the code, and option 3 as a regression check.

## Recommended architecture

- Date formatting takes a zone parameter; the default comes from the user's profile, not the server.
- A test helper builds instants with explicit zones.
- The CI matrix includes two zones.

## Execution flow

1. The test creates an instant of 23:30 UTC on 1 March and formats it for `Europe/London` and `America/New_York`, asserting both results.
2. The same test passes on every machine because no step reads the local zone.

## Trade-offs

- Explicit zones add parameters through the code.
- A CI matrix doubles some job time; limit it to the date-sensitive tests.

## Edge cases

- **Daylight saving changes** on a date near the switch; include one such case.
- **Stored timestamps** should be UTC; display conversion happens at the edge.

## Failure recovery

- A bug report in another zone is reproduced by running the same test with that zone.

## Testing strategy

- Parameterised tests over zones and instants around midnight and DST transitions.
- Assert no test in the suite reads `process.env.TZ`.

## Interview cross-questions

1. Why is setting the zone in CI a weak fix? (Answer: it hides the dependency instead of removing it.)
2. Where should timestamps be stored? (Answer: in UTC, converted only for display.)
3. Why inject the clock? (Answer: tests then control the instant and do not depend on when they run.)
