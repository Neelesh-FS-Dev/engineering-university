---
id: S004
title: "A flash sale price change expires a hot cache key and the database falls over"
difficulty: intermediate
module: redis-caching
scale_assumptions: "Hypothetical: a product page reads one hot product key 4,000 times per second; the key's cache TTL expires at the same moment as a campaign starts; the database handles 300 queries per second for this query. Numbers are for this exercise."
status: drafted
---

## Problem

A campaign changes the price of a popular product. The cached product entry expires. In the first second, about 4,000 requests miss the cache and each one queries the database for the same row. The database slows, the requests pile up, and the product page times out.

## Constraints

- The price shown must not be older than a few seconds after the campaign starts.
- The product page must keep responding, even if slower, during the refill.
- The fix must not require a deploy.

## Naive approach

Cache-aside with a 60-second TTL. On a miss, every request queries the database and writes the result back.

## Why it fails

- Thousands of concurrent misses all reach the database before the first write completes (a cache stampede).
- Identical TTLs on many keys written together expire together.
- Timeouts on the database call are long, so requests queue behind slow queries and hold connections.

## Possible solutions

1. **Single-flight loading with a lock.** The first miss takes a `SET NX PX` lock and loads the value; other requests wait briefly and read the result. This is the pattern tested in [Lesson L011](/learn/redis-caching/redis-caching-strategies-and-stampedes), where 200 concurrent misses produced one load.
2. **Early refresh.** Refresh the key before it expires, when a background job sees the TTL drop below a threshold, so readers rarely see a miss.
3. **Jittered TTLs.** Spread expiries so that many keys do not expire together.

Combine option 1 for the hot key with option 3 for the general case. Option 2 suits known campaigns, where you can schedule the refresh.

## Recommended architecture

- Product reads use cache-aside with single-flight loading and a bounded wait.
- The campaign tool writes the new price to the cache directly at the start time, so the first reader already sees it.
- The database call has a short timeout and a concurrency limit per instance, so a slow database cannot queue unbounded work.

## Execution flow

1. The campaign tool writes the new product price to Redis at the start time, with a jittered TTL.
2. Readers hit the cache. No miss occurs, so the database sees no extra load.
3. If the key does expire unexpectedly, one request loads it under the lock; the rest wait up to the bounded wait, then read the value.

## Trade-offs

- Writing the cache from the campaign tool couples two systems. Keep the database as the source of truth and the write as a best-effort update that the TTL will correct.
- A bounded wait means some requests get a slower response or an error during a refill. Choose the bound from the page's latency budget.

## Edge cases

- **The lock holder crashes.** The lock's expiry releases it, and the next request loads the value.
- **The database is slow for another reason.** Single-flight helps but cannot fix a slow database. The concurrency limit keeps the damage bounded.
- **Stale price after a campaign ends.** The reverse change must also reach the cache; use the same write path.

## Failure recovery

- If the database is overloaded, shed requests at the edge with a cached degraded page showing the last known price, and rate limit the miss path.
- After recovery, verify the cache hit rate returns to its normal level.

## Testing strategy

- Run 500 concurrent readers against an expired key and assert one database query.
- Expire 10,000 keys written at the same instant and assert their expiry times are spread across the jitter window.
- Load test the campaign start with the real traffic profile and watch the miss rate and database queue depth.

## Interview cross-questions

1. Why not simply make the TTL very long? (Answer: the price must update within seconds; a long TTL serves stale prices unless the write path also updates the cache.)
2. What is the difference between single-flight and a lock held by a request? (Answer: they are the same idea; single-flight is the request-level name, and the lock makes it work across instances.)
3. How does jitter help? (Answer: keys written together expire together; jitter spreads the misses over time.)
