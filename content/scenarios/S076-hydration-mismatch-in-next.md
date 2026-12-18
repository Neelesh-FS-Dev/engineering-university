---
id: S076
title: "Server-rendered pages flicker because the HTML differs from the first client render"
difficulty: intermediate
module: advanced-react
scale_assumptions: "Hypothetical: a Next.js page shows the current time and the user's locale-based greeting; the server renders with UTC and the client with the user's zone; hydration warnings appear in production logs. Numbers are for this exercise."
status: drafted
---

## Problem

The page renders on the server with one value and on the client with another. React reports a hydration mismatch, discards the server HTML, and re-renders, which causes a visible flicker.

## Constraints

- The first HTML must match what the first client render produces.
- The user's own values must still appear quickly.
- The fix must not disable server rendering for the page.

## Naive approach

Suppress the warning with `suppressHydrationWarning` on the element.

## Why it fails

The warning is a signal that the two renders differ. Suppressing it hides the difference and leaves the flicker in place, and it does not prevent the client from replacing the content.

## Possible solutions

1. **Render a neutral placeholder on the server and first client render**, then set the personal value in an effect after mount. The first HTML is then identical on both sides.
2. **Move the value to the client entirely** for parts that depend on the device, accepting a brief empty state.
3. **Pass the value to the server** where it is known, such as the user's stored zone in a cookie, so the server renders the right value the first time.

Use option 3 for stable preferences, option 1 for values only the browser knows, and option 2 for content that is fully personal.

## Recommended architecture

- Server reads the locale from a cookie and renders the greeting on the server.
- Time-dependent values are formatted on the client after mount, with a neutral placeholder before that.
- Any `Date.now()` or `Math.random()` in render is moved out of the render path.

## Execution flow

1. The server renders with the cookie's zone; the HTML carries the correct greeting.
2. The client's first render uses the same value, so hydration matches.
3. A time-dependent value updates after mount, without replacing the page.

## Trade-offs

- A cookie-based preference is only as current as the last visit.
- Placeholders can cause layout shift; reserve space for them.

## Edge cases

- **Browser extensions** that modify the DOM before hydration can cause mismatches that the app did not cause; check in a clean profile.
- **Time zones** differ between server and client at midnight; compute date-dependent output from the same input.

## Failure recovery

- A mismatch report in production is reproduced by rendering the page with the same cookie and clock.

## Testing strategy

- Render the page on the server and in a test DOM with the same inputs; assert identical markup.
- Assert no hydration warnings appear in the browser console during a test run.

## Interview cross-questions

1. What is hydration? (Answer: React attaching event handlers to server-rendered HTML, which expects the same markup as its first client render.)
2. Why is suppressing the warning wrong? (Answer: it hides a real difference that still causes replacement and flicker.)
3. Why use a cookie for preferences? (Answer: the server can render the right value on the first response.)
