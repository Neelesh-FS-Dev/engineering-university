---
id: S040
title: "A field changes meaning in a release and two partners' integrations break"
difficulty: intermediate
module: api-backend-architecture
scale_assumptions: "Hypothetical: a public API with 40 integrating partners; the field amount changed from pounds to pence in one release; no version was bumped. Numbers are for this exercise."
status: drafted
---

## Problem

A release changed the amount field from pounds to pence, to fix a rounding bug. Partners who read amount as pounds now show prices a hundred times too high, and two partners charged customers the wrong amount before the change was noticed.

## Constraints

- The fix to the rounding bug must be kept.
- Existing partners must keep working during a deprecation period.
- Affected customers must be identified and corrected.

## Naive approach

Change the field, note it in the changelog, and tell partners by email after the release.

## Why it fails

A change to the meaning of an existing field is breaking even when the type is the same. Partners reading the field silently misinterpret it, and a changelog is not read in time.

## Possible solutions

1. **New field, old field kept.** Add `amount_minor` (pence) and keep `amount` in pounds, marked deprecated, until partners move.
2. **New version** of the API for the new meaning, with the old version kept running for a published window.
3. **Sunset headers** and usage tracking on the old field, so remaining callers are known.

Use option 1 for a small change and option 2 for a large one. Option 3 applies to both. The principle is in [Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting): changing a field's meaning needs a new name or version.

## Recommended architecture

- Both fields returned, with the old one annotated as deprecated in the schema.
- A `Sunset` header and a deprecation date, published in advance.
- Per-partner usage metrics for the old field.

## Execution flow

1. Release adds `amount_minor`; `amount` stays in pounds.
2. Partners are notified with the date and example requests.
3. Usage of `amount` is tracked; partners still using it get reminders.
4. After the sunset date and with no usage, `amount` is removed in a new version.

## Trade-offs

- Two fields for a period increases the response size and the documentation burden.
- Keeping an old version costs maintenance until the sunset date.

## Edge cases

- **Partners who cache responses** may hold old meanings; include a version in cache keys where it matters.
- **Mobile or embedded clients** that cannot be updated quickly need a longer window.

## Failure recovery

- For the affected customers, the orders table identifies every charge computed from the wrong field; refunds are computed and reviewed before they are sent.
- Rollback restores the old meaning for everyone, but the rounding fix must be reapplied under a new name.

## Testing strategy

- Contract tests for each partner's documented usage against both fields.
- A schema diff in CI that fails when a field's documented meaning changes without a new name.

## Interview cross-questions

1. Why is a changed meaning breaking even when the type is unchanged? (Answer: clients read the value and act on it without any error.)
2. What does a sunset header tell a client? (Answer: the date after which the endpoint or field may stop working.)
3. How do you find out who still uses the old field? (Answer: per-client usage metrics, recorded from the API keys.)
