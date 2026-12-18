---
id: S043
title: "The payment provider says paid but the order service still says pending for a day"
difficulty: advanced
module: transactions-locking
scale_assumptions: "Hypothetical: 20,000 payments per day; about 0.2 percent of confirmations fail to reach the order service because of deploys or timeouts; a reconciliation job runs hourly. Numbers are for this exercise."
status: drafted
---

## Problem

Some customers are charged but their orders stay pending. The order service never received the confirmation, or received it and failed partway. Nothing alerted, so the gap grew for a day.

## Constraints

- The provider is the source of truth for money; the order service must match it.
- Reconciliation must be safe to run repeatedly.
- Customers must get their orders without manual steps where possible.

## Naive approach

Wait for the provider's webhook to arrive and trust that it will.

## Why it fails

Webhooks can be lost during deploys, can time out, or can fail processing. Without a second path to the truth, the only signal is a customer complaint.

## Possible solutions

1. **Reconciliation job** that lists the provider's successful charges for the period and compares them with orders, marking differences.
2. **Pending-age alert.** Any order pending longer than its expected confirmation time raises an alert.
3. **Repair action** that re-applies the provider's status using the same idempotent transition as the webhook.

Use all three. The reconciliation finds gaps, the alert finds them quickly, and the repair uses the same code path as a webhook so it cannot diverge.

## Recommended architecture

- Hourly reconciliation with the provider's list API, using the order's payment reference.
- Repair calls the same `markPaid` transition as the webhook handler, which is idempotent ([Scenario S002](/scenarios/S002)).
- Discrepancies that the job cannot repair go to a queue for a person.

## Execution flow

1. The job fetches successful charges from the provider since the last run.
2. For each charge without a paid order, it calls `markPaid` with the provider's reference.
3. Each repair is logged; discrepancies older than an hour are escalated.

## Trade-offs

- Polling the provider costs API quota; batch by time window.
- The repair path must be exercised regularly, or it breaks unnoticed.

## Edge cases

- **Refunds and disputes** change state after the charge; reconciliation must read their status too.
- **The provider's list is delayed** for some transactions; do not repair charges younger than the provider's documented delay.

## Failure recovery

- If the job is down for a day, it processes the backlog in windows, not one huge request.

## Testing strategy

- Drop a webhook in a test environment, run reconciliation, and assert the order becomes paid exactly once.
- Run the job twice; assert no second effect.

## Interview cross-questions

1. Why does a webhook alone not guarantee consistency? (Answer: webhooks can be lost; reconciliation provides a second path.)
2. Why reuse the webhook's transition? (Answer: one code path keeps the two sources from diverging.)
3. Why wait before repairing a charge? (Answer: the provider may still be finalising it.)
