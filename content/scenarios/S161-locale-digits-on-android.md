---
id: S161
title: "Prices show Arabic-Indic digits on some Android phones and the checkout total fails to parse"
difficulty: beginner
module: react-native
scale_assumptions: "Hypothetical: an app used in 14 locales; the price field is formatted with the device locale and then parsed back to a number on the client; about 2 percent of devices use a locale with non-Latin digits. Numbers are for this exercise."
status: drafted
---

## Problem

Some users see prices written with non-Latin digits, and the app's own parser cannot read them. The total shown at checkout is then zero or fails to submit.

## Constraints

- Users should see numbers in the format they expect.
- Values sent to the server must always be in a fixed, machine-readable form.
- Parsing must not depend on the device locale.

## Naive approach

Format for display and parse the displayed string back to a number.

## Why it fails

Display formatting depends on the device's locale, and parsing back from display text makes the system depend on the locale too. A digit set the parser does not expect breaks the value.

## Possible solutions

1. **Keep money as integers** in minor units internally, and format only at the edge for display ([Scenario S092](/scenarios/S092)).
2. **Never parse display text.** Inputs bind to a numeric value, and the formatter is used only for output.
3. **Normalise digits** if user input must be parsed, mapping locale digits to Latin digits before conversion, which the `Intl` APIs and a small mapping can handle.

Use options 1 and 2 as the rule. Option 3 is only for free-text input from users.

## Recommended architecture

- Amounts as integers in the domain and the API.
- A single formatter module for display, with the locale passed in.
- Input fields use numeric controls where possible, with validation on the value.

## Execution flow

1. The server returns 1250 minor units.
2. The formatter displays it as the locale's currency format, using the device's digits.
3. Checkout submits 1250, not the displayed text, so the locale does not matter.

## Trade-offs

- Formatting in several places must use the same module, or the display will drift.
- Users who type amounts need a clear error when input is unreadable.

## Edge cases

- **Right-to-left layouts** need the formatter's output placed correctly; test them.
- **Decimal separators** differ by locale; the integer model makes this a display issue only.

## Failure recovery

- A value that cannot be parsed from user input shows a message with an example, and does not submit.

## Testing strategy

- Format and round-trip amounts under several locales with non-Latin digits; assert the submitted value is unchanged.
- Assert no code path parses formatted display strings.

## Interview cross-questions

1. Why is parsing display text risky? (Answer: the display depends on the device, so the parse depends on it too.)
2. What should go over the wire? (Answer: a locale-neutral value, such as an integer in minor units.)
3. Where does formatting belong? (Answer: at the edge, for display only.)
