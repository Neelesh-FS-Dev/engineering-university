---
id: S123
title: "Customers see gaps in order numbers and assume orders were lost"
difficulty: beginner
module: databases
scale_assumptions: "Hypothetical: order numbers come from a database sequence; some transactions roll back after the number is taken; the store has 900 orders a day. Numbers are for this exercise."
status: drafted
---

## Problem

Order numbers go 1041, 1042, 1044. Customers and support think order 1043 was lost. In fact, the sequence was advanced by a transaction that later rolled back.

## Constraints

- Customers must not be confused by gaps.
- Order numbers must stay unique.
- The sequence must stay fast under concurrent inserts.

## Naive approach

Compute the next order number with `SELECT max(number) + 1`.

## Why it fails

Two concurrent transactions read the same maximum and assign the same number. The unique constraint then rejects one, or worse, the code does not check and two orders share a number.

## Possible solutions

1. **Keep the sequence and explain the gaps.** Sequences are not transactional: values are used even when a transaction rolls back. This is documented behaviour, and gaps are normal. The [PostgreSQL sequence documentation](https://www.postgresql.org/docs/16/functions-sequence.html) describes it.
2. **Separate the customer reference from the internal key.** The internal key is the sequence; the customer sees a reference generated after the order is committed, so gaps are invisible.
3. **A gapless counter** if the business or the law requires consecutive numbers. It serialises every order and must be paid for in throughput.

Use option 2 by default. Option 3 is only correct where the rule is a legal requirement for consecutive numbers.

## Recommended architecture

- Internal ID from a sequence.
- Customer-facing reference assigned on commit, or the sequence value with a documented policy.
- Support tools show the internal ID and the reference together.

## Execution flow

1. Each order takes the next sequence value inside its transaction.
2. If the transaction rolls back, the value is not reused, so a gap appears in the internal IDs only.
3. The customer sees the committed reference.

## Trade-offs

- Gapless numbering limits throughput to one order at a time for the counter.
- Separate references add a lookup for support.

## Edge cases

- **Invoices required by law** to be consecutive may need a gapless series per fiscal year; check the rule before choosing.
- **Caching sequence values** in the database can create larger gaps after a restart; expected behaviour.

## Failure recovery

- Gaps are not errors; a report that counts orders should count committed rows, not the sequence range.

## Testing strategy

- Insert 1,000 orders concurrently, roll back some; assert all committed numbers are unique.
- Assert the customer reference is unique and present for every committed order.

## Interview cross-questions

1. Why aren't sequences transactional? (Answer: making them so would serialise all inserts, which is the cost sequences exist to avoid.)
2. Why not `max() + 1`? (Answer: concurrent transactions read the same maximum.)
3. When must numbers be gapless? (Answer: when a rule requires it, such as some tax invoice series.)
