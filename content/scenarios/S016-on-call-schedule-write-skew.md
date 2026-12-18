---
id: S016
title: "Two engineers both go off call because each checked the other was still on"
difficulty: advanced
module: transactions-locking
scale_assumptions: "Hypothetical: an on-call scheduling tool where each team needs at least one engineer on call at all times; two requests run at the same moment for the same shift. Numbers are for this exercise."
status: drafted
---

## Problem

The rule is that at least one engineer must stay on call. Engineer A and engineer B each request to go off call at the same moment. Each request counts the people on call, sees two, and removes itself. The result is zero people on call.

## Constraints

- At least one person must be on call for every shift, always.
- Requests from different shifts must not block each other.

## Naive approach

Count the people on call in the same transaction, and if the count is greater than one, remove the requester.

## Why it fails

This is write skew. The two transactions read overlapping data, write different rows, and each check is valid on its own snapshot. Under REPEATABLE READ or READ COMMITTED, neither conflicts, so both commit. [Lesson L010](/learn/transactions-locking/isolation-locking-and-idempotency) demonstrates the anomaly.

## Possible solutions

1. **SERIALIZABLE isolation** with retry on serialisation failure (SQLSTATE 40001). The database detects the dependency and aborts one transaction.
2. **Lock a shared row.** Each shift has a row; both transactions lock it with `SELECT ... FOR UPDATE` before counting. Serialises requests for the same shift only.
3. **Constraint through a materialised count.** Maintain an on-call count column updated with a conditional statement, so it cannot drop below one.

Use option 2 for clarity, with option 1 as the general safety net. Option 3 is elegant when the rule is a simple count.

## Recommended architecture

- A `shifts` row per team and time window, locked for every change to its on-call set.
- Retry logic for 40001 in the service layer.

## Execution flow

1. Request A locks the shift row. Request B waits.
2. A counts two on call, removes itself, and commits.
3. B acquires the lock, counts one, and is refused with a clear message.

## Trade-offs

- SERIALIZABLE aborts more often under contention, so the retry loop must be bounded.
- Locking the shift row serialises changes to that shift, which is the intended effect.

## Edge cases

- **A shift with a single engineer** who requests leave. Refused by the same rule.
- **Overlapping shifts** involving the same person. The rule must be checked for each team separately.

## Failure recovery

- If the rule is broken by a bug, an alert on zero-coverage intervals triggers a manual assignment.

## Testing strategy

- Race two removals for a two-person shift: assert one succeeds and one is refused.
- Run the same race at SERIALIZABLE without the lock: assert one transaction fails with 40001 and retries.

## Interview cross-questions

1. What is write skew? (Answer: two transactions read the same data, write different rows, and together violate a rule each one checked alone.)
2. Why does REPEATABLE READ not prevent it? (Answer: it prevents lost updates on the same row, not conflicts across different rows.)
3. Why is a lock on a shared row a valid fix? (Answer: it makes the two checks run one after the other, so each sees the other's effect.)
