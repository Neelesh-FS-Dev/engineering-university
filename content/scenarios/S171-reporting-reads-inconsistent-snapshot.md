---
id: S171
title: "A monthly report shows more paid orders than payments, because it read two tables at different moments"
difficulty: intermediate
module: transactions-locking
scale_assumptions: "Hypothetical: a report reads the orders table, then the payments table in a separate query, while payments are being written; the report runs for about 40 seconds. Numbers are for this exercise."
status: drafted
---

## Problem

The report counts paid orders from one query and payments from another. Between the two queries, new payments are committed, so the numbers describe different moments and do not reconcile.

## Constraints

- Figures that must match must come from one consistent view.
- Long reports must not block writes.
- The cost of consistency must be measured.

## Naive approach

Run the two queries one after another and compare the totals.

## Why it fails

Each query sees the data as committed when it runs. Work between the queries changes the second answer.

## Possible solutions

1. **Read both in one transaction at a repeatable snapshot**, so both queries see the same committed state. Under PostgreSQL's `REPEATABLE READ`, a transaction keeps one snapshot ([Lesson L010](/learn/transactions-locking/isolation-locking-and-idempotency)).
2. **Report from a fixed time bound**, such as payments created before a chosen instant, applied to both tables.
3. **Build the report from a projection** that is updated with each change, so both figures come from the same derived state.

Use option 1 for ad hoc reports and option 2 for scheduled ones. Option 3 is worth it when reports run often.

## Recommended architecture

- Report job opens one read-only, repeatable-read transaction for all queries.
- The run records the snapshot time with the output.
- Reports that run long use a replica with the same snapshot approach.

## Execution flow

1. The job begins a repeatable-read transaction; its first query fixes the snapshot.
2. Both queries run inside it; new writes are invisible to the report.
3. The output records the snapshot time, so anyone can reproduce it.

## Trade-offs

- A long transaction holds back cleanup of old row versions; keep reports short or run them on a replica ([Scenario S083](/scenarios/S083)).
- Snapshot-based reports lag the live data by the report's start time.

## Edge cases

- **Reports spanning several databases** have no shared snapshot; use a time bound and accept the limit.
- **Retries of the report** should use the same snapshot time to give the same answer.

## Failure recovery

- A report that disagrees with the ledger is rerun with the recorded snapshot time to reproduce the figure.

## Testing strategy

- Start the report, commit a payment in the middle, and assert the report's two totals still agree.
- Assert the snapshot time is written with each report run.

## Interview cross-questions

1. Why do two queries disagree? (Answer: each sees committed data at its own moment, and writes happen between them.)
2. What does a repeatable-read snapshot give? (Answer: every query in the transaction sees the same committed state.)
3. Why record the snapshot time? (Answer: a report can then be reproduced exactly later.)
