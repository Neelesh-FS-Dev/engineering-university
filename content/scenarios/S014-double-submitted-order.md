---
id: S014
title: "A customer double-clicks Place order and gets two orders and two charges"
difficulty: intermediate
module: transactions-locking
scale_assumptions: "Hypothetical: 4,000 orders per hour at peak; mobile networks cause retries; about 0.5 percent of checkouts are submitted twice. Numbers are for this exercise."
status: drafted
---

## Problem

A slow mobile connection makes the checkout button appear to do nothing, so the customer taps it again. Two orders are created and two charges are attempted. One charge is refunded by hand, but support spends hours matching them.

## Constraints

- A retry of the same intent must return the same order.
- Two different intents from the same customer (two real orders) must both succeed.
- The fix must work even if the client has no bug of its own.

## Naive approach

Disable the button after the first tap.

## Why it fails

Disabling the button in the client does not help when the first request is still in flight after a network timeout, or when the app is reloaded. The server still receives two requests.

## Possible solutions

1. **Idempotency key per checkout attempt.** The client generates a key when the cart is confirmed and sends it with every attempt. The server stores the key with a unique constraint and returns the original order for repeats.
2. **Unique constraint on the cart.** A cart can produce one order. Simple, but it blocks legitimate re-orders of the same cart.
3. **Client-side disable as a courtesy.** It reduces duplicates but is not a guarantee.

Use option 1, with option 3 for a better experience. Option 2 is only right when a cart must map to exactly one order.

## Recommended architecture

- Checkout API requires `Idempotency-Key` ([Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting)).
- The order insert and the key record happen in one transaction.
- Payment uses its own idempotency key derived from the order ID.

## Execution flow

1. Tap one sends the request with key K. The server creates order 101 and key K in one transaction.
2. Tap two (or the retry after a timeout) sends key K again. The unique constraint or the lookup returns order 101 with its status.
3. Payment is attempted once for order 101.

## Trade-offs

- Keys must be stored for a retention window, which needs cleanup.
- A key reused with a different body must be rejected, not treated as a retry.

## Edge cases

- **Same key, different cart contents.** Return a conflict error.
- **Retry while the first request is still running.** The second waits on the first's transaction or gets a conflict, depending on the implementation; either way no second order is created.

## Failure recovery

- For duplicates that already happened, a reconciliation job matches orders with the same cart and time window and refunds the extra charge after review.

## Testing strategy

- Send the same request five times concurrently; assert one order and one payment attempt.
- Send two different carts concurrently; assert two orders.
- Reuse a key with a different body; assert a conflict.

## Interview cross-questions

1. Why is client-side disable not enough? (Answer: requests can be sent again after a timeout, from another device, or by a bug.)
2. Why store the response with the key? (Answer: the retry must return the same result, including the order ID.)
3. Why a key per attempt rather than per cart? (Answer: a customer may legitimately order the same cart again later.)
