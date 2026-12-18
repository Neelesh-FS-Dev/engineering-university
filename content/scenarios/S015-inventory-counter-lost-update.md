---
id: S015
title: "Warehouse stock counts drift below zero during a sale"
difficulty: intermediate
module: transactions-locking
scale_assumptions: "Hypothetical: a warehouse table with 50,000 SKUs; a flash sale produces 300 stock decrements per second on the same 20 SKUs; the stock must never go below zero. Numbers are for this exercise."
status: drafted
---

## Problem

Stock counts for popular SKUs go negative during a sale, and the warehouse ships items it does not have. The code reads the stock, subtracts the quantity in application code, and writes the new value back.

## Constraints

- Stock never goes below zero.
- Decrements from concurrent orders are all counted.
- The solution must not serialise unrelated SKUs.

## Naive approach

```ts
const row = await db.query('SELECT stock FROM skus WHERE id = $1', [id]);
if (row.stock >= qty) {
  await db.query('UPDATE skus SET stock = $1 WHERE id = $2', [row.stock - qty, id]);
}
```

## Why it fails

Two requests read 10, both decide 10 is enough for a quantity of 3, and both write 7. One decrement is lost, and the true stock is 4, not 7. This is the lost update described in [Lesson L010](/learn/transactions-locking/isolation-locking-and-idempotency).

## Possible solutions

1. **Conditional decrement in one statement.** `UPDATE skus SET stock = stock - $2 WHERE id = $1 AND stock >= $2 RETURNING stock`. No row returned means insufficient stock. The check and the change are atomic.
2. **Row lock with `SELECT ... FOR UPDATE`** inside a transaction. Correct, but holds the lock longer.
3. **Reservation table.** Record each reservation as a row and derive available stock; better for audit, more work to query.

Use option 1 for the hot path. Option 3 is worth it when reservations need expiry, as in the ticket booking lesson.

## Recommended architecture

- Conditional decrement during checkout, inside the order transaction.
- A constraint `CHECK (stock >= 0)` as a backstop.
- Reconciliation against the physical count nightly.

## Execution flow

1. Order A decrements by 3: the row matches, stock becomes 7.
2. Order B decrements by 8 at the same time: the conditional update matches the row only after order A commits, sees 7 < 8, and returns no row. Order B is rejected.

## Trade-offs

- A hot SKU is a single row; every decrement queues on its lock. For very hot SKUs, shard the stock into several rows and sum them.
- The `CHECK` constraint makes a bug fail loudly, but the error must be handled.

## Edge cases

- **Order cancelled after payment.** The increment must also be atomic and recorded.
- **Stock adjusted by the warehouse** during a sale. Adjustments use the same conditional pattern with an audit row.

## Failure recovery

- Negative stock found in production: freeze the SKU, reconcile with the count, and record the adjustment with a reason.

## Testing strategy

- 200 concurrent orders for a SKU with stock 50 of quantity 1: assert exactly 50 succeed and the final stock is 0.
- Assert the `CHECK` constraint rejects a direct negative update.

## Interview cross-questions

1. Why is read-then-write wrong even with a transaction at READ COMMITTED? (Answer: the transaction does not prevent another transaction from changing the row between the read and the write.)
2. What does the conditional update rely on? (Answer: each statement re-evaluates its `WHERE` on the current row version.)
3. How do you handle a very hot SKU? (Answer: split the stock across rows and sum them, accepting that the exact per-row check becomes approximate.)
