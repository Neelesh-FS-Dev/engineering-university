---
id: S149
title: "Staging sent real invoice emails to customers because its payment webhook pointed at the production endpoint"
difficulty: intermediate
module: cicd-observability
scale_assumptions: "Hypothetical: staging and production share one payment provider account; staging's webhook URL was copied from production during setup; staging processes real customer events for two days. Numbers are for this exercise."
status: drafted
---

## Problem

Test environments received live events from the payment provider because their webhook configuration pointed to production. Staging sent invoice emails and updated order states for real customers.

## Constraints

- Non-production environments must never act on real customer data.
- Test workflows must still be possible.
- The problem must be prevented, not just noticed.

## Naive approach

Ask engineers to set the webhook correctly by hand.

## Why it fails

Manual configuration drifts. Copy-paste errors happen during setup, and nothing checks them afterwards.

## Possible solutions

1. **Separate accounts or test modes** for non-production environments, so the provider's live events never reach them.
2. **Verify the environment identity** in each webhook: the event carries an account or mode field, and the handler rejects events that do not match its environment.
3. **Generate configuration from code** with the environment named in it, so the value is reviewed, not typed.
4. **Alert on production-shaped traffic** in non-production environments, such as live-mode events.

Use options 1 and 2 as the controls. Options 3 and 4 catch mistakes early.

## Recommended architecture

- Staging uses the provider's test mode with its own keys.
- Handlers refuse events whose mode does not match the environment, and log the refusal.
- Configuration generated from environment definitions and checked in CI.

## Execution flow

1. A live event arrives at staging; the handler sees live mode and refuses it.
2. The refusal raises an alert; the team fixes the configuration.
3. Staging receives only test events from its own account.

## Trade-offs

- Separate test accounts need their own setup and test data.
- Strict checks can block a deliberate test with live-like data; use fixtures instead.

## Edge cases

- **Emails and SMS** may be sent by a separate provider; they need the same environment guard.
- **Databases copied from production** into staging carry real personal data; anonymise them.

## Failure recovery

- Affected customers are identified from staging logs and the provider's records, and the correct communications are sent.

## Testing strategy

- Send a live-mode event to staging; assert it is refused and logged.
- Assert outbound email in staging goes only to an allow-list of test addresses.

## Interview cross-questions

1. Why isn't a manual setting enough? (Answer: nothing checks it, and copies drift.)
2. What does the mode check protect? (Answer: the handler's environment is confirmed before any action.)
3. Why guard email as well? (Answer: a message to a real customer cannot be recalled.)
