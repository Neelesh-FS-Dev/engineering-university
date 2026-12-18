---
id: S148
title: "Customers are promised items that one warehouse has already shipped, because stock is summed from warehouses that report at different times"
difficulty: intermediate
module: transactions-locking
scale_assumptions: "Hypothetical: five warehouses, each reporting stock to a central service every 15 minutes; the storefront shows the sum; warehouses ship continuously. Numbers are for this exercise."
status: drafted
---

## Problem

The storefront shows stock summed across warehouses. Each warehouse reports every 15 minutes, so the total can include stock already shipped. Customers buy items that are gone, and cancellations follow.

## Constraints

- The storefront must not promise stock that does not exist.
- Reporting should stay cheap.
- Stock changes from shipments must be reflected quickly.

## Naive approach

Sum the last reported stock from each warehouse.

## Why it fails

Between reports, shipments reduce real stock but not the reported number. The sum is stale by up to 15 minutes for each warehouse.

## Possible solutions

1. **Reserve at purchase** against a single stock record per warehouse, updated by the warehouse as it ships ([Scenario S015](/scenarios/S015)), so the purchase checks the current count.
2. **Allocate per order** to one warehouse at checkout, and decrement that warehouse's count in the same transaction.
3. **Show availability with a buffer**, such as "in stock" only when the total exceeds the expected demand for the period.

Use option 2 for correctness and option 3 for display. Option 1 is the building block for both.

## Recommended architecture

- Each warehouse has a stock record updated in near real time for shipments.
- Checkout allocates from one warehouse with a conditional decrement.
- The storefront display uses the same data with a short cache.

## Execution flow

1. A customer buys one item; the allocation step picks a warehouse with stock and decrements it conditionally.
2. If the decrement fails, the next warehouse is tried.
3. The shipment event updates the warehouse's stock as items leave.

## Trade-offs

- Real-time stock updates from warehouses need reliable integration; a missed event leaves a count wrong.
- Allocation at checkout can send an order to a distant warehouse; the business rule decides.

## Edge cases

- **Warehouse offline** must be excluded from allocation without failing the order.
- **Returns** increase stock only after inspection; model them as a separate state.

## Failure recovery

- A count mismatch found by a physical audit is corrected with a recorded adjustment, and the cause is investigated.

## Testing strategy

- Ship items while checkouts run concurrently; assert no order is allocated more than the warehouse holds.
- Assert the storefront total is never higher than the sum of current warehouse counts beyond the cache window.

## Interview cross-questions

1. Why is a summed report stale? (Answer: it reflects a past moment for each warehouse, and the warehouses are changing constantly.)
2. Why allocate at checkout? (Answer: the stock is decremented at the moment the promise is made.)
3. What is the trade-off of a display buffer? (Answer: it shows "in stock" less often, in exchange for fewer broken promises.)
