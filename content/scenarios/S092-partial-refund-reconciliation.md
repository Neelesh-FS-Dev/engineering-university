---
id: S092
title: "Partial refunds issued by support do not match the amounts the payment provider reports"
difficulty: advanced
module: microservices-events
scale_assumptions: "Hypothetical: 15,000 refunds a month, many partial; the provider rounds per-currency minor units; support issues refunds through an admin tool that also calls the provider. Numbers are for this exercise."
status: drafted
---

## Problem

The internal ledger and the provider disagree by small amounts each month. Some refunds were recorded in pounds with two decimal places, the provider stores pence as integers, and a few refunds were issued twice from the admin tool after timeouts.

## Constraints

- Money must be stored and compared in integer minor units.
- A refund must be issued at most once for each request.
- Reconciliation must explain every difference.

## Naive approach

Store amounts as floating-point numbers and sum them in the report.

## Why it fails

Floating-point values cannot represent every decimal exactly, so sums drift. Rounding happens in different places in the ledger and the provider, so totals disagree.

## Possible solutions

1. **Integer minor units** everywhere: pence as integers, never floats. Currency decimal places come from a table.
2. **Idempotency keys on refunds**, as in [Scenario S014](/scenarios/S014), so a repeated admin action returns the original refund.
3. **Reconciliation with explained differences**: each refund is matched by provider reference, and any difference is listed with a reason code.

Use all three. Integers remove the drift, the key removes duplicates, and matching makes what is left visible.

## Recommended architecture

- Money type in code holding an integer and a currency code; arithmetic rejects mixed currencies.
- Refund request carries a key derived from the original payment and the requested amount.
- Nightly match of refunds against the provider's list by reference.

## Execution flow

1. Support requests a partial refund of 1234 pence with a key.
2. The service records the refund intent, calls the provider with the same key, and stores the provider's reference.
3. The reconciliation matches the reference; a missing match is listed for review.

## Trade-offs

- Integer money needs a small library or careful types; the cost is small compared with the errors avoided.
- Keys derived from amounts must change if the amount changes; a different amount is a different refund.

## Edge cases

- **Currencies with zero or three decimal places** need the table, not an assumption of two.
- **Refunds after currency conversion** need the rate recorded.

## Failure recovery

- Corrections are posted as new ledger entries, not edits to old ones.

## Testing strategy

- Property test: random amounts summed in two orders give the same total.
- Replay a timed-out refund twice; assert one provider refund.

## Interview cross-questions

1. Why are floats wrong for money? (Answer: binary floating point cannot store many decimal fractions exactly, so sums drift.)
2. Why key the refund on the amount too? (Answer: a different amount is a different operation and must not return the old result.)
3. Why not edit old ledger entries? (Answer: the history is what reconciliation and audit rely on.)
