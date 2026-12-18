---
id: S068
title: "A monthly report is missing a few hundred orders placed at the end of each month"
difficulty: intermediate
module: databases
scale_assumptions: "Hypothetical: an orders table with 30 million rows; the report uses created_at between two dates; timestamps are stored in UTC; the finance team works in Europe/London. Numbers are for this exercise."
status: drafted
---

## Problem

The March report is short by every order placed on 31 March. The query looks reasonable, but its boundary is wrong.

## Constraints

- Each order must fall into exactly one month, in the zone finance uses.
- The query must still use an index on the timestamp.
- Daylight saving changes must not shift totals.

## Naive approach

```sql
SELECT count(*) FROM orders
WHERE created_at BETWEEN '2026-03-01' AND '2026-03-31';
```

## Why it fails

`BETWEEN` is inclusive at both ends, and a bare date means midnight at the start of that day. The upper bound `'2026-03-31'` is therefore 00:00 on 31 March, so every order placed on 31 March is excluded. Widening it to `'2026-03-31 23:59:59'` still misses the last fraction of a second, and it ignores the London offset: UK clocks change to BST on 29 March 2026, so a London day does not start at UTC midnight.

## Possible solutions

1. **Half-open range in the business zone.** Convert the month boundaries to instants in `Europe/London` and query `created_at >= start AND created_at < next_start`, using UTC values.
2. **Store a local date** alongside the timestamp when reporting by business day is common.
3. **Reporting view** that does the conversion once, with the index on the underlying timestamp preserved.

Use option 1 for ad hoc queries and option 3 for the recurring report.

## Recommended architecture

- A helper that computes month boundaries in the reporting zone and returns UTC instants.
- Half-open intervals everywhere reports use dates.
- The report's total reconciled against the payment provider's monthly total.

## Execution flow

1. The report computes `2026-03-01 00:00 Europe/London` as a UTC instant and `2026-04-01 00:00 Europe/London` the same way.
2. The query selects `created_at >= start AND created_at < end`, using the timestamp index.
3. The total matches the reconciliation.

## Trade-offs

- Half-open ranges read less naturally; document the convention.
- Storing a local date duplicates data that must be kept consistent.

## Edge cases

- **The day the clocks change** has 23 or 25 hours; the instant-based boundaries handle this, while adding 24 hours to a date does not.
- **Orders with a null timestamp** are not in any month; report them separately.

## Failure recovery

- If a report was wrong for a past period, recompute with the corrected boundary and send a correction with the difference.

## Testing strategy

- Test boundaries for every month, including the DST change dates, against a fixed list of orders.
- Assert the total over all months equals the total over the year.

## Interview cross-questions

1. Why are half-open intervals safer? (Answer: consecutive ranges share an end point with no gap or overlap.)
2. Why does the zone matter for a monthly total? (Answer: the same instant falls on different dates in different zones.)
3. Why not convert the column in the query? (Answer: wrapping the column in a function prevents the index from being used.)
