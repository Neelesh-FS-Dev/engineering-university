---
id: S066
title: "The metrics database runs out of memory after someone labels a metric with the user ID"
difficulty: intermediate
module: cicd-observability
scale_assumptions: "Hypothetical: a metrics system with about 500 series per service before the change; a new label holds the user ID with 2 million distinct users; each series costs about 3 KB of memory. Numbers are for this exercise."
status: drafted
---

## Problem

A developer adds a `user_id` label to a request counter to debug one customer. The metric now creates a series per user. The metrics store slows, then runs out of memory, and dashboards for every service go blank.

## Constraints

- Debugging for one user must still be possible.
- Monitoring for all services must keep working.
- Limits must be enforced automatically, not by memory.

## Naive approach

Ask developers to remember not to add high-cardinality labels.

## Why it fails

Each distinct label combination is a new series that the store keeps in memory. One label with millions of values multiplies the series count by that number, and a single change can break the whole system.

## Possible solutions

1. **Keep high-cardinality data in logs or traces**, which are built for per-request detail, and link to them from dashboards.
2. **Enforce a series limit** per metric and per service in the metrics pipeline, dropping or rejecting new series above the limit with an alert.
3. **Relabel at ingestion** to drop or bucket labels known to be unbounded.

Use all three. Logs and traces handle the per-user question, and the limit and relabelling stop the next accident.

## Recommended architecture

- A list of allowed label names per metric family, reviewed in code.
- A cardinality dashboard showing series count per metric.
- Alerts when a metric's series count grows by more than a set percentage in a day.

## Execution flow

1. A developer adds the `user_id` label in a change.
2. CI's label check rejects it because the name is not on the allowed list.
3. If it slips through, the ingestion limit drops new series and raises an alert.

## Trade-offs

- Limits can drop legitimate series during a real spike; the alert is the signal to act.
- Trace and log queries are slower than a metric query for aggregates.

## Edge cases

- **Histogram buckets** multiply series per label combination; count them in the budget.
- **Ephemeral labels** such as pod names change on every deploy and create new series over time.

## Failure recovery

- Remove the bad series with the store's delete tooling after the change is reverted; plan for the memory to come back slowly.

## Testing strategy

- CI test that fails when a metric uses a label outside the allow-list.
- A load test that adds 10,000 synthetic series and asserts the limit drops the excess.

## Interview cross-questions

1. What is cardinality? (Answer: the number of distinct series, which is the product of the distinct values of each label.)
2. Why are logs better for per-user detail? (Answer: each log line is stored once, so the cost grows with events, not with the number of distinct values.)
3. What does a series limit protect? (Answer: the rest of the metrics system from one bad metric.)
