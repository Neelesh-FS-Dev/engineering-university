---
id: S109
title: "A refund is converted at today's exchange rate, so the customer receives less than they paid"
difficulty: intermediate
module: databases
scale_assumptions: "Hypothetical: a store charges in euros and reports in pounds; an order paid in euros is refunded eight weeks later; the exchange rate moved about 4 percent in that period. Numbers are for this exercise."
status: drafted
---

## Problem

Refunds are calculated by converting the reporting currency amount at the current exchange rate. The customer's refund in euros is therefore smaller than what they paid, or the store records a loss that was not real.

## Constraints

- A refund must return the amount the customer paid, in the currency they paid.
- Reporting must still convert consistently.
- Rates must be auditable.

## Naive approach

Store amounts in pounds and convert to euros at the current rate when refunding.

## Why it fails

The conversion happens at a different time from the charge. The store's reported figure and the customer's payment diverge.

## Possible solutions

1. **Store the original currency and amount** with the payment, and refund in that currency and amount. Conversion is only for reporting.
2. **Record the rate used at the charge** and the rate date, so reports and reconciliations can explain any conversion.
3. **Refund against the original payment** through the provider, which handles the currency itself.

Use options 1 and 3 for refunds, and option 2 for reporting.

## Recommended architecture

- Each payment stores currency, amount in minor units, and the rate at charge time if conversion is recorded.
- Refund requests reference the payment and the amount in its currency.
- Reporting converts with a dated rate table, and the table is versioned.

## Execution flow

1. The customer paid 50.00 euros, stored with its euro amount and the day's rate.
2. The refund is requested for 50.00 euros against the original payment.
3. Reporting shows the pound equivalent using the rate on the day of each transaction.

## Trade-offs

- Storing both currencies adds columns and a rule for which one is authoritative.
- Dated rate tables need a source and an update process.

## Edge cases

- **Partial refunds** in the original currency, with rounding rules applied once ([Scenario S105](/scenarios/S105)).
- **Fees** charged in one currency and refunded in another need an explicit rule.

## Failure recovery

- A refund issued in the wrong currency is corrected with a documented adjustment, with the rates used recorded.

## Testing strategy

- Refund a euro payment after a rate change; assert the refund amount equals the original euro amount.
- Assert the reporting total equals the sum of the converted transactions at their own dates.

## Interview cross-questions

1. Why refund in the original currency? (Answer: the customer paid that amount; converting later changes what they receive.)
2. What does recording the rate allow? (Answer: a later reader can reproduce the conversion.)
3. Who sets the authoritative rate? (Answer: the business decides and documents the source; the design must make it visible.)
