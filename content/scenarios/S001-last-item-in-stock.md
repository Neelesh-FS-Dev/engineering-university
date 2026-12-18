---
id: S001
title: "100 users try to buy the last item in stock"
difficulty: intermediate
module: js-ts-internals
scale_assumptions: "Hypothetical: one product row with stock = 1; 100 concurrent checkout requests within 200 ms; one PostgreSQL primary; the API runs as 4 Node.js instances. Numbers are for this exercise, not measured."
status: drafted
---

## Problem

A product has one unit left. One hundred customers press "Buy" within a fraction of a second. The business rule: exactly one order may succeed, and the stock must never go negative.

## Constraints

- Stock is a single integer per product, stored in PostgreSQL.
- Four API instances handle requests, so an in-process lock cannot protect the row.
- Customers should get a clear "sold out" answer, not a server error.
- The checkout flow calls a payment provider. Payment happens after the stock is reserved, so a failed payment must release the unit.

## Naive approach

```js
const product = await db.query('SELECT stock FROM products WHERE id = $1', [id]);
if (product.rows[0].stock > 0) {
  await db.query('UPDATE products SET stock = stock - 1 WHERE id = $1', [id]);
  await createOrder(userId, id);
}
```

## Why it fails

Every request reads `stock = 1` before any of them writes. All hundred pass the check and decrement the row, so stock goes to -99. This is the classic read-modify-write race. It also appears in JavaScript code that awaits between the read and the write, as [Lesson L002](/learn/js-ts-internals/event-loop-and-async-execution) shows: each `await` lets other requests run.

## Possible solutions

1. **Atomic conditional update.** Move the check into the write. The database evaluates the condition and the decrement as one statement.
2. **Row lock inside a transaction.** `SELECT ... FOR UPDATE` serialises the requests for that row.
3. **Optimistic version check.** Read the version, then update only if the version is unchanged, and retry on conflict.
4. **Queue the requests.** Route all purchases for a product through one consumer. Correct, but it adds latency and a new failure mode.

For a single hot row, option 1 is the simplest correct choice. Option 2 is useful when the checkout needs several statements to succeed together.

## Recommended architecture

```sql
-- Returns one row when the unit was reserved, zero rows when sold out.
UPDATE products
SET stock = stock - 1
WHERE id = $1 AND stock > 0
RETURNING stock;
```

The request handler then:

1. Runs the conditional update. Zero rows returned means "sold out": respond with HTTP 409 and stop.
2. Creates an order in state `pending_payment` with an idempotency key from the client.
3. Calls the payment provider with that key.
4. On success, marks the order `paid`. On failure or timeout, marks it `cancelled` and runs `UPDATE products SET stock = stock + 1 WHERE id = $1`, in the same transaction as the status change.

A reconciliation job finds orders stuck in `pending_payment` for longer than the payment timeout, and releases their units.

## Execution flow

1. Request A arrives. The conditional update matches the row and returns `stock = 0`. A reserves the unit.
2. Requests B to Z run the same statement. Each one matches zero rows, because the condition `stock > 0` is now false, and receives 409.
3. A's payment succeeds. The order becomes `paid`. Nothing else changes.

The database serialises the updates on the row, so only one can satisfy the condition.

## Trade-offs

- The conditional update is fast, but a hot row limits throughput to what one row lock can handle. Flash sales need a different design, such as a pre-allocated pool of tokens or a queue.
- Reserving before payment means abandoned checkouts hold stock until the timeout. A shorter reservation window reduces that, at the cost of more timeouts.

## Edge cases

- **Duplicate click.** The same user sends two requests. The idempotency key on the order makes the second create return the first order, and the stock decrements only once.
- **Timeout after the database write.** The client receives an error, but the unit is reserved. The reconciliation job releases it if the order never becomes `paid`.
- **Payment succeeds after release.** The job has already released the unit. The order must be refunded or the unit reclaimed. Make the state transitions explicit so this case is visible.
- **Restocking.** Adding stock while purchases are running is safe with the same statement. Use a separate inventory ledger if you need an audit trail.

## Failure recovery

- If a worker dies after reserving and before calling the payment provider, the pending order is found by the reconciliation job and released.
- Alert when the count of `pending_payment` orders exceeds a threshold. This is the earliest sign of a broken payment integration.

## Testing strategy

- **Concurrency test.** Start 100 parallel requests against a product with stock 1 and assert exactly one order is `paid` or `pending_payment`, and stock is 0 and never negative. Run it 50 times, since a race shows up intermittently.
- **Failure injection.** Make the payment stub time out for half the requests and assert the stock equals the number of `paid` orders at the end.
- **Idempotency test.** Replay the same request with the same key and assert one order.

## Interview cross-questions

1. Why is the naive check-then-update wrong even though it runs in a transaction at the default isolation level? (Answer: under READ COMMITTED, both transactions can read `stock = 1`; the fix is the conditional write or a row lock.)
2. What changes if the product has 1,000,000 units and one million buyers in a minute? (Answer: a single row becomes the bottleneck. Shard the stock across rows, or pre-allocate tokens, and accept that the last few units may be assigned by a secondary rule.)
3. Why release the stock in the same transaction as the status change? (Answer: otherwise a crash between the two leaves an inconsistent state.)
