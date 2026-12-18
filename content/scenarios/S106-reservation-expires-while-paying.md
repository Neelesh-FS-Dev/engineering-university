---
id: S106
title: "A customer completes payment after their stock reservation expired, and the order fails"
difficulty: intermediate
module: transactions-locking
scale_assumptions: "Hypothetical: stock is reserved for 10 minutes at checkout; about 4 percent of payments complete after the reservation expires; the item is often sold out again within minutes. Numbers are for this exercise."
status: drafted
---

## Problem

A customer pays after their reservation timed out. The order is rejected because the stock went to someone else, even though the customer paid and the payment succeeded. Support refunds them manually.

## Constraints

- A paid order must not fail for reasons the customer caused.
- Reservations must still release stock for abandoned checkouts.
- The payment and the stock decision must stay consistent.

## Naive approach

Extend the reservation to 30 minutes.

## Why it fails

A longer hold reduces stock for other buyers and still fails for slow payments. It treats the symptom as a timing problem.

## Possible solutions

1. **Confirm at payment time with a fallback**: if the reservation has expired, try to reserve again; if stock is available, proceed; if not, refund automatically and tell the customer immediately.
2. **Keep the reservation alive during payment** with a heartbeat from the checkout page, so an active payment is not expired.
3. **Treat payment success as authoritative**: once the provider confirms, the order is created and the stock is taken from the pool, with oversell handled by a documented policy such as backorder.

Use option 1 as the default, option 2 for the active window, and option 3 only where backorders are acceptable.

## Recommended architecture

- Reservation has an expiry and a state; payment confirmation re-checks it in the same transaction as the order.
- Automatic refund path for payments that cannot be fulfilled, with the customer notified at once.
- Metrics on late payments and their outcomes.

## Execution flow

1. The customer pays at minute 12; the reservation expired at minute 10.
2. The confirmation step attempts a conditional decrement; if stock remains, the order completes.
3. If not, the payment is refunded automatically with the idempotency key, and the customer is told.

## Trade-offs

- Heartbeats add requests from the checkout page.
- Automatic refunds need care to avoid refunding twice ([Scenario S043](/scenarios/S043)).

## Edge cases

- **The payment provider's confirmation arrives after the refund** from a timeout. The state machine must handle both orders.
- **Partial stock** for multi-item orders: all or nothing for the order.

## Failure recovery

- A reconciliation step matches paid orders with fulfilled ones and refunds any that could not be fulfilled.

## Testing strategy

- Let the reservation expire and then confirm payment; assert the order completes if stock remains and refunds otherwise.
- Run the confirmation twice; assert one order.

## Interview cross-questions

1. Why is a longer reservation not a fix? (Answer: it holds stock from others and still fails for the slowest payments.)
2. What does confirmation re-check? (Answer: whether the stock is still available at the moment money changes hands.)
3. Why refund automatically? (Answer: the customer paid for something the business cannot give; the money must go back quickly.)
