---
id: S087
title: "After a cache restart, the first minutes of traffic overload the database"
difficulty: intermediate
module: redis-caching
scale_assumptions: "Hypothetical: a product catalogue cache with 400,000 entries; the cache cluster restarts during a maintenance window; the database handles 2,000 reads per second when the cache is warm and crashes at 10,000. Numbers are for this exercise."
status: drafted
---

## Problem

The cache restarts empty. Every request for a product misses and hits the database. The database saturates within seconds, and the site times out until the cache fills.

## Constraints

- The cache must be able to restart without a long degradation.
- Warm-up must not add a spike of its own.
- Freshness must not regress.

## Naive approach

Let the cache fill from traffic.

## Why it fails

Traffic arrives at full rate and every request misses. The misses are the load, and nothing limits them.

## Possible solutions

1. **Persist the cache** (Redis snapshots or AOF) so a restart keeps data, where the platform supports it and the data is not too stale.
2. **Warm up before traffic** by loading the hottest keys from a list of recent access, with a rate limit.
3. **Request coalescing and a miss limit** so concurrent misses for one key share one load, as in [Lesson L011](/learn/redis-caching/redis-caching-strategies-and-stampedes), and excess misses are queued or served stale.
4. **Serve stale data** during warm-up, with a flag that marks it as stale.

Use 2 and 3 for the common case, and 1 when persistence is available. Option 4 keeps the site up during a long warm-up.

## Recommended architecture

- Hot key list persisted from access logs.
- A warm-up job that loads hot keys at a fixed rate before the cache is added to the load balancer.
- Locks for misses so each key loads once per miss burst.

## Execution flow

1. The new cache starts; the warm-up job loads the top keys at 2,000 per second.
2. The load balancer adds the cache when a threshold of hot keys is present.
3. Misses for cold keys are coalesced and rate limited, so the database sees a steady load.

## Trade-offs

- A warm-up delays readiness; tune the threshold against the time to fill.
- Persisted data can be stale after a long outage; the warm-up must refresh what it loads.

## Edge cases

- **The hot list** becomes stale when products change popularity; refresh it daily.
- **Cache eviction** during warm-up can remove entries just loaded; size the cache with headroom.

## Failure recovery

- If the database starts to saturate, the miss limit sheds load and serves a degraded response for cold keys.

## Testing strategy

- Restart the cache in a load test; assert database reads stay under the limit throughout.
- Assert concurrent misses for one key produce a single database read.

## Interview cross-questions

1. Why is a cold cache dangerous? (Answer: it converts all traffic into database traffic at once.)
2. What does a miss limit do? (Answer: it caps how many requests reach the database at once.)
3. Why refresh warm-up data? (Answer: persisted or loaded values can be out of date.)
