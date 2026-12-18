---
id: S057
title: "One Redis key for a trending product takes 90 percent of a shard's traffic"
difficulty: advanced
module: redis-caching
scale_assumptions: "Hypothetical: a Redis cluster with 6 shards; a flash-sale product's counter key receives 40,000 increments per second; the shard holding it saturates at 100,000 operations per second. Numbers are for this exercise."
status: drafted
---

## Problem

The shard holding a trending product's stock counter is saturated, and latency for every key on that shard rises. Adding shards does not help, because one key lives on one shard.

## Constraints

- The product's stock must stay accurate enough to avoid overselling.
- Other keys on the same shard must not suffer.
- The fix should not require a rewrite of the inventory system.

## Naive approach

Keep one counter and increment it on each sale.

## Why it fails

A single key has one owner shard. Its traffic cannot be spread by adding shards, and everything else on that shard shares the load.

## Possible solutions

1. **Shard the counter.** Split the stock into N keys (for example 16), each holding a slice. Writes pick a slice at random; reads sum the slices. Consistency is weaker, so the check needs care.
2. **Batch increments** in the application, sending one command per 100 sales instead of 100 commands.
3. **Local buffering with a reservation**: the database hands out blocks of stock to app instances, and instances sell from their block. This is the reservation approach from [Scenario S015](/scenarios/S015).

Use option 3 for money-sensitive stock, option 1 for counters where small inaccuracy is acceptable, and option 2 to reduce command volume.

## Recommended architecture

- Stock held in the database as the authority, with blocks reserved to Redis slices.
- Hot keys detected from command statistics, so only hot products are split.
- A limit per product on requests per second, protecting the shard from abuse.

## Execution flow

1. A flash sale starts; the product's stock is divided into 16 slices in Redis.
2. Each sale decrements a random slice with a conditional script; when a slice is empty, the request tries another.
3. The database records the authoritative sale and reconciles slices periodically.

## Trade-offs

- Sum-over-slices reads are slower and can briefly show a wrong total.
- Reservation blocks can strand stock in an instance that stops.

## Edge cases

- **A slice runs out early** while others have stock; the retry picks another slice, and the empty-check must scan all slices.
- **Reconciliation drift** from a crash; the nightly comparison catches it.

## Failure recovery

- If the hot key is unavailable, sales for that product pause rather than oversell.

## Testing strategy

- Load test with 40,000 increments per second on one product; assert the shard stays below its limit and no slice goes negative.
- Assert total stock sold never exceeds the initial stock across all slices.

## Interview cross-questions

1. Why does adding shards not help a hot key? (Answer: one key maps to one shard, so all its load lands there.)
2. What is the cost of sharding a counter? (Answer: reads must sum several keys, and the total is less immediately consistent.)
3. Why keep the database as authority? (Answer: Redis may lose data; the database is the record of sales.)
