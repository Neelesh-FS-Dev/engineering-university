---
id: S090
title: "A mobile app shows yesterday's sales to users in Sydney because it asks for the date in UTC"
difficulty: intermediate
module: networking-browser
scale_assumptions: "Hypothetical: a sales dashboard used in 18 time zones; the app sends a date parameter computed from the device clock in UTC; users in Sydney (UTC+10 or +11) see the previous day at certain hours. Numbers are for this exercise."
status: drafted
---

## Problem

Users in Sydney see yesterday's totals in the morning. The app sends the current date computed in UTC, so between local midnight and 10 or 11am Sydney time, the UTC date is still yesterday.

## Constraints

- Each user's "today" must follow their own zone.
- Reports must agree with the business calendar for each region.
- The API must not depend on the server's zone.

## Naive approach

Format `new Date()` with `toISOString().slice(0, 10)` and send it.

## Why it fails

`toISOString` always uses UTC. The date it returns is the UTC date, which differs from the local date for part of each day in most zones.

## Possible solutions

1. **Send the zone** with the request, from the device's configured zone, and compute the local date on the server or the client with that zone.
2. **Send the day as a local date string** computed with the device's zone (for example with `Intl.DateTimeFormat` and the `timeZone` option), and let the server treat it as a calendar day in the business zone for that account.
3. **Let the server decide** the business day from the account's zone and the request time, which is the most consistent when reports belong to the account rather than the device.

Use option 3 for reporting, and option 1 when the device's own view matters.

## Recommended architecture

- Dates in the API are explicit: a calendar date plus a zone, or an instant in UTC.
- The client never relies on the device's implicit UTC conversion for display.
- The server stores timestamps in UTC and converts with the account's zone.

## Execution flow

1. The app sends the request with the user's zone identifier.
2. The server computes the start and end instants for that zone's day.
3. The report covers the same day the user sees on their clock.

## Trade-offs

- The account's zone must be set correctly; a wrong setting shows the wrong day consistently.
- Multiple zones for one business need a rule for which one applies.

## Edge cases

- **Daylight saving changes** make some days 23 or 25 hours long; computing boundaries from instants handles it ([Scenario S068](/scenarios/S068)).
- **Users who travel** may want their device zone; offer a choice.

## Failure recovery

- If a user reports the wrong day, compare the zone they have set with the zone of the device.

## Testing strategy

- Test the date computation at 00:30 and 10:30 in Sydney with the device clock mocked; assert the date is the local day.
- Test across a daylight saving change for one zone.

## Interview cross-questions

1. What does `toISOString` return? (Answer: the date in UTC, always.)
2. Why is the account zone better for reports? (Answer: the business day belongs to the business, not to the traveller's phone.)
3. What must an API send for a date? (Answer: either a calendar date with its zone, or an unambiguous instant.)
