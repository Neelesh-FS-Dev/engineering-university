---
id: S023
title: "Redis fills up and evicts session keys, logging users out at random"
difficulty: intermediate
module: redis-caching
scale_assumptions: "Hypothetical: one Redis instance holds 2 GB of cached catalogue data and 200 MB of sessions; maxmemory is 2.2 GB with allkeys-lru; users are logged out when sessions disappear. Numbers are for this exercise."
status: drafted
---

## Problem

Users report being logged out during busy periods. The sessions live in the same Redis instance as a large product cache. When memory fills, the eviction policy removes least recently used keys, which include sessions of users who were idle for a while.

## Constraints

- Sessions must not be evicted while they are valid.
- The cache can lose entries freely; sessions cannot.
- The fix should not require buying a much larger instance straight away.

## Naive approach

Set `maxmemory-policy allkeys-lru` on the shared instance.

## Why it fails

`allkeys-lru` treats every key as a cache entry. Sessions that are idle longer than the cache entries are evicted first. The policy is right for a cache and wrong for data that must survive.

## Possible solutions

1. **Separate instances** for sessions and cache. Sessions use a policy that never evicts (`noeviction`) and are sized with headroom; the cache uses an allkeys policy.
2. **Key prefixes and volatile policies.** Give cache keys a TTL and use `volatile-lru`, so only keys with a TTL are evicted. Sessions must then have no TTL, or their TTL must be the session lifetime, which is more fragile.
3. **Move sessions to the database or a signed token store** if sessions do not need the speed.

Use option 1. It makes the failure modes separate and easy to reason about. The policy reference is in the [Redis eviction documentation](https://redis.io/docs/latest/develop/reference/eviction/).

## Recommended architecture

- Session Redis: `noeviction`, persistence on, replica for failover, sized for peak sessions plus headroom.
- Cache Redis: `allkeys-lru`, no persistence needed.
- Alerts on memory use at 80 percent for each instance.

## Execution flow

1. Cache fills; the cache instance evicts cold product entries as designed.
2. The session instance keeps all sessions; its memory alert fires before it reaches its limit.
3. Users stay logged in through the peak.

## Trade-offs

- Two instances cost more to run and monitor.
- `noeviction` turns a full instance into write errors; the application must handle them and alert.

## Edge cases

- **Session writes fail** when the instance is full. Sessions should fail closed for new logins and keep existing ones readable where possible.
- **Keyspace mixed by accident**, such as a cache job writing into the session namespace. Namespaces and separate instances prevent this.

## Failure recovery

- If the session instance fills, raise its memory limit first, then investigate what wrote unexpected keys with `--bigkeys` and key prefix counts.

## Testing strategy

- Fill the cache instance to its limit in a test environment; assert session keys remain present.
- Fill the session instance and assert writes return an out-of-memory error that the application handles.

## Interview cross-questions

1. Why is `allkeys-lru` wrong for sessions? (Answer: it may evict any key, including valid sessions.)
2. What does `volatile-lru` do? (Answer: it evicts only keys that have a TTL.)
3. Why not keep both in one instance with a larger memory? (Answer: a bigger instance delays the problem; separate policies remove it.)
