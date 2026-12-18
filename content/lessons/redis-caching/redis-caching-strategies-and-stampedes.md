---
id: L011
slug: redis-caching-strategies-and-stampedes
module: redis-caching
order: 1
day: 11
title: "Redis, caching strategies and cache stampedes"
summary: "What Redis is good at, the caching patterns (cache-aside, write-through, write-behind), how TTLs and eviction work, how a cache stampede happens and how a lock prevents it, and what to do when Redis is down during peak traffic."
difficulty: intermediate
prerequisites: [L008, L002]
tags: [redis, caching, ttl, eviction, stampede, distributed-lock, persistence, resilience]
related: [L010, L012]
status: drafted
quiz:
  - question: "Which caching pattern writes to the database first and then updates or invalidates the cache on each read or write path?"
    options:
      - "Write-behind caching."
      - "Cache-aside (lazy loading): the application reads the cache, loads from the database on a miss, and fills the cache."
      - "Write-through caching only."
      - "Read-through with no TTL."
    answer: 1
    explanation: "Cache-aside leaves the application in charge. It reads the cache first, loads from the source on a miss, and fills the cache. Writes usually update the database and delete the cache entry."
  - question: "Ten thousand requests arrive for a key that has just expired. What is the usual name for the resulting load on the database?"
    options:
      - "Cache warming."
      - "A cache stampede (thundering herd), where many misses reach the source at once."
      - "Write amplification."
      - "A split brain."
    answer: 1
    explanation: "When a popular key expires, every concurrent request misses and goes to the database. A lock, request coalescing, or probabilistic early refresh limits the load to one loader call."
  - question: "What does a Redis SET with NX and PX do when used as a lock?"
    options:
      - "It sets the value only if the key does not exist, with an expiry in milliseconds, so a crashed holder cannot hold the lock forever."
      - "It deletes the key after one second and then sets it."
      - "It locks the entire Redis server."
      - "It writes to disk before returning."
    answer: 0
    explanation: "NX makes the set conditional on absence, which gives mutual exclusion. PX sets a lease, so a holder that crashes releases the lock when it expires. Releasing must use compare-and-delete so a slow holder cannot delete a newer holder's lock."
interview:
  - question: "Describe the cache-aside pattern and its failure modes."
    level: intermediate
    answer: "On read, check the cache; on a miss, load from the database, write to the cache with a TTL, and return. On write, update the database and then delete (not update) the cache entry, so a stale value is not written back over a fresh one. Failure modes: a stale read between the database commit and the cache delete; a race where a slow reader writes an old value after a writer deletes the key; a stampede when a hot key expires; and a cache outage that sends all traffic to the database. Each has a mitigation: short TTLs, versioned keys, locks or coalescing for stampedes, and a fallback path that protects the database."
    signal_source: author
    follow_ups:
      - "Why delete the cache entry instead of updating it on write?"
      - "How do versioned keys avoid the write-back race?"
  - question: "Redis is down at peak traffic. What does your service do?"
    level: senior
    answer: "Decide per use case. For a product page, fail open: serve from the database with a per-instance concurrency limit and a circuit breaker, so the database is protected and the page still works, possibly slower. For rate limiting or a session store, fail closed or use a local fallback limiter, because failing open removes the protection. Set client timeouts short (tens of milliseconds) so a dead Redis does not stall requests, and alert on the fallback rate. Recovery should not stampede the database: warm keys gradually, or let the circuit breaker close slowly."
    signal_source: author
    follow_ups:
      - "What is a circuit breaker and how does it differ from a retry?"
      - "How would you size the database for the fallback load?"
  - question: "Why is Redis single-threaded for commands, and why is that not a bottleneck?"
    level: intermediate
    answer: "Redis executes commands on one main thread, so each command is atomic and there are no locks around its data structures. The data structures are in memory and most commands are O(1) or O(log N), so one core can process a very high command rate. Network I/O and some background work (such as persistence and lazy freeing) use other threads in recent versions. The bottleneck is usually a slow command (for example KEYS, or an O(N) scan of a huge collection), a large value transfer, or the network, which is why such commands are avoided on production paths."
    signal_source: author
    follow_ups:
      - "What is the danger of KEYS in production, and what do you use instead?"
      - "How does Redis Cluster split data across nodes?"
references:
  - title: "Data types"
    source: Redis
    url: https://redis.io/docs/latest/develop/data-types/
    type: official-docs
    difficulty: beginner
    why: "The data structures (strings, hashes, sorted sets, streams) and their complexity."
  - title: "Key eviction"
    source: Redis
    url: https://redis.io/docs/latest/develop/reference/eviction/
    type: official-docs
    difficulty: intermediate
    why: "The maxmemory eviction policies and when to use each."
  - title: "Persistence"
    source: Redis
    url: https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/
    type: official-docs
    difficulty: intermediate
    why: "RDB snapshots and AOF logs, and their data-loss trade-offs."
  - title: "Distributed locks with Redis"
    source: Redis
    url: https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/
    type: official-docs
    difficulty: advanced
    why: "The SET NX PX locking pattern and its limits under failure."
  - title: "Introduction to Redis Lua scripting (EVAL)"
    source: Redis
    url: https://redis.io/docs/latest/develop/interact/programmability/eval-intro/
    type: official-docs
    difficulty: intermediate
    why: "Atomic server-side scripts, used here for compare-and-delete."
  - title: "SCAN"
    source: Redis
    url: https://redis.io/docs/latest/commands/scan/
    type: official-docs
    difficulty: beginner
    why: "The non-blocking alternative to KEYS for iterating over keys."
  - title: "ACL"
    source: Redis
    url: https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/
    type: official-docs
    difficulty: intermediate
    why: "Per-user authentication and command permissions for Redis."
  - title: "ioredis"
    source: GitHub (redis)
    url: https://github.com/redis/ioredis
    type: repo
    difficulty: beginner
    why: "The Node.js client used in the lab tests, including its Lua and pipeline support."
---

## What is it

Redis is an in-memory data store that holds values in data structures such as strings, hashes, lists, sets, sorted sets, streams and bitmaps. Clients send commands over TCP, and the server executes them one at a time on its main thread. Because the data lives in memory, reads and writes take microseconds. Redis is most often used as a cache, a counter, a rate limiter, a lock and a lightweight message channel.

A cache is a copy of data that is faster to read than its source, kept with the understanding that it may be stale. Caching is a trade between latency and consistency. Almost every production incident involving a cache comes from forgetting that trade.

## Why does it exist

Databases are durable and general, so reads from them cost disk I/O, query planning and network round trips. Many reads are the same reads repeated thousands of times per second: a product page, a configuration value, a user's permissions. Serving those from memory reduces database load and latency. The challenge is keeping the copy correct enough, and keeping the system standing when the copy is missing.

## Prerequisites

- You should understand database reads and writes, and why the database is the source of truth ([Lesson L008](/learn/databases/sql-nosql-and-storage-internals)).
- You should know what a race condition is ([Lesson L002](/learn/js-ts-internals/event-loop-and-async-execution)).
- Knowledge of transactions from [Lesson L010](/learn/transactions-locking/isolation-locking-and-idempotency) helps with the write-path discussion.

## How it works internally

**Data structures and commands.** Redis stores keys in a hash table, and each value has a type. `GET` and `SET` are O(1) for strings. A sorted set keeps members ordered by score in a skip list plus a hash table, so `ZADD` and rank queries are O(log N). Commands are atomic: no other client sees a half-applied `HSET` with several fields.

**Single main thread.** Command execution happens on one thread, so no locking is needed inside the data structures. Client I/O and some background tasks use additional threads in recent Redis versions. Long-running commands block every client, which is why O(N) commands on large collections are dangerous on live paths.

**Expiry.** A key can have a TTL. Redis removes expired keys in two ways: lazily, when a key is accessed after its expiry, and actively, through a background sampling cycle that removes a random sample of keys with TTLs. A key may therefore linger in memory after it expires, until it is sampled or accessed.

**Eviction.** When memory reaches `maxmemory`, Redis applies an eviction policy. `allkeys-lru` and `allkeys-lfu` evict any key by recency or frequency; `volatile-*` policies evict only keys with a TTL; `noeviction` returns errors on writes. A cache should use an allkeys policy; a store of data that must not disappear should use `noeviction` and be sized accordingly. The [eviction reference](https://redis.io/docs/latest/develop/reference/eviction/) lists the policies.

**Persistence.** Redis can snapshot memory to disk (RDB) at intervals, or append every write to a log (AOF) with a configurable fsync policy. Both reduce data loss after a restart, but neither makes Redis a durable primary store unless you accept the trade-offs. The [persistence documentation](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/) describes the options.

**Scaling.** A single instance handles very high command rates. Beyond that, Redis Cluster shards keys across nodes by hash slot. Replication copies data to replicas, which are asynchronous by default, so a failover can lose recent writes.

**Lua scripts.** `EVAL` runs a Lua script atomically on the server. A script can check a condition and change several keys without another client interleaving, which is how the compare-and-delete release in this lesson is implemented.

## Step-by-step execution flow

A product page reads its product through cache-aside, with a lock to prevent a stampede when the key expires:

1. The request calls `GET product:42`. The key is present, so the response returns in about a millisecond.
2. The key expires. The next request calls `GET product:42` and misses.
3. The request calls `SET lock:product:42 <token> PX 5000 NX`. It succeeds and becomes the loader.
4. The loader queries the database, then calls `SET product:42 <json> EX <ttl + jitter>`.
5. The loader runs a Lua script that deletes the lock only if the stored token matches its own.
6. Requests that missed while the lock was held poll `GET product:42` every 50 milliseconds, and return as soon as the value appears.

## Architecture

```mermaid
flowchart LR
  C[Clients] --> A[App instances]
  A -->|GET / SET NX PX| R[(Redis)]
  A -->|miss: one loader| DB[(Database)]
  A -. Redis down: fallback path with concurrency limit .-> DB
  R -. replication .-> RR[(Replica)]
```

The application holds the logic for misses, locks and fallbacks. Redis itself does not know that a key is a cache.

## Real-world analogy

A hotel front desk keeps copies of the room list on a whiteboard. When a room changes status, the clerk erases the board entry instead of writing a new guess, so the next guest checks the register. If the board is blank for a popular room and fifty guests ask at once, one clerk goes to the register while the others wait a moment for the answer to be written up. If the whiteboard falls off the wall, the desk has to use the register directly, and it should only let a few clerks do that at a time.

## Practical example

The cache-aside function below runs in the lab against a local Redis server. The self-check sends 200 concurrent requests for one missing key, first through a naive version and then through the locked version.

| Version | Loader calls | Requests that succeeded |
|---|---|---|
| Naive cache-aside | 200 | 200 |
| Cache-aside with lock | 1 | 200 |

The loader in the test takes 100 milliseconds, which stands in for a database query.

## Production-level code examples

```ts
import { randomUUID } from 'node:crypto';

// Compare-and-delete: only the holder of the lock may release it.
const RELEASE = `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end`;

export async function cachedWithLock<T>(
  redis: Redis,
  key: string,
  loader: () => Promise<T>,
  { ttlSec = 60, lockMs = 5000, waitMs = 50, maxWaits = 40 } = {},
): Promise<T> {
  const hit = await redis.get(key);
  if (hit !== null) return JSON.parse(hit) as T;

  const lockKey = `lock:${key}`;
  const token = randomUUID();
  const acquired = await redis.set(lockKey, token, 'PX', lockMs, 'NX');
  if (acquired === 'OK') {
    try {
      const value = await loader();
      const jitter = Math.floor(Math.random() * Math.max(1, ttlSec * 0.1)); // spread expiries
      await redis.set(key, JSON.stringify(value), 'EX', ttlSec + jitter);
      return value;
    } finally {
      await redis.eval(RELEASE, 1, lockKey, token);
    }
  }
  for (let i = 0; i < maxWaits; i++) {
    await new Promise((r) => setTimeout(r, waitMs));
    const v = await redis.get(key);
    if (v !== null) return JSON.parse(v) as T;
  }
  throw new Error(`cache for ${key} still empty after waiting; retry later`);
}
```

This is the file `cache.mjs` in the lab, with types added. The waiting requests give up after `waitMs × maxWaits` (two seconds by default) and return an error that a caller can convert to a retry-later response. They do not fall through to the database, because that would reintroduce the stampede.

## Trade-offs

- **Cache-aside versus write-through.** Cache-aside is simple and tolerates cache loss, but readers can see stale data until the TTL or the next write. Write-through keeps the cache current on writes, at the cost of extra latency and writes that may never be read.
- **Write-behind versus durability.** Write-behind acknowledges writes before the database has them, which is fast and risky: a crash loses the queued writes. Use it only when the loss is acceptable and the queue is durable.
- **Short TTL versus hit rate.** A short TTL bounds staleness but lowers the hit rate and raises database load. Choose the TTL from the staleness the business accepts.
- **Lock versus coalescing.** A lock is simple, and it works across processes. Coalescing (sharing one in-flight promise per key inside one process) needs no Redis round trip, but it does not cover multiple instances.

## Performance implications

- A cache hit costs one network round trip to Redis. Keep the round trip short by placing Redis in the same region and reusing connections.
- Large values cost transfer and parse time. Store only the fields a page needs.
- A hot key can overload one node in a cluster, because all its traffic goes to one shard. Replicate hot keys under several names, or cache them in the application for a few seconds.
- Pipelining (sending several commands before reading replies) reduces round trips for multi-key reads.

## Security considerations

- Redis stores data in memory without authentication by default in older setups. Enable authentication (ACLs in Redis 6 and later), bind to private addresses, and use TLS across networks.
- Do not expose Redis to the internet. Instances left open to the internet are a common route to data theft and ransom, so the network boundary is the first control.
- Cache keys can leak information. Keys derived from user data, such as email addresses, expose that data to anyone with read access to Redis.
- Cached responses can include data a user should not see. Key the cache by everything that changes the response: user, tenant, locale and permission set.

## Scalability considerations

- Shard by key with Redis Cluster when one node's memory or command rate is the limit.
- Plan memory with headroom. Fragmentation and copy-on-write during snapshots can need extra memory.
- Use replicas for read scaling, but remember replication is asynchronous.
- A cache that is shared by many services becomes a shared dependency. Give each service its own key prefix and its own memory limit where possible.

## Common mistakes

- **Using KEYS in production.** It scans the whole keyspace and blocks other clients. Use SCAN with a cursor.
- **Updating the cache on write without a version.** A slow reader can write an old value after the writer updated the cache.
- **No TTL on cache keys.** Keys accumulate until memory is full and eviction surprises you.
- **Treating Redis as the only copy of important data.** Without a durable source, a restart or a failover loses it.
- **Forgetting the timeout on Redis calls.** A slow Redis makes every request slow.
- **Caching errors.** A failed database call cached as an empty value keeps the error alive for the TTL.

## Edge cases and failure scenarios

- **Redis is down during peak traffic.** Fallback paths must protect the database: use a bounded concurrency limit, a circuit breaker and short client timeouts. Decide fail-open or fail-closed per use case.
- **Lock holder crashes.** The lease (PX) expires and another request takes over. If the holder was merely slow, both may load the value; the result is still correct if the loader is idempotent.
- **Failover loses recent writes.** Asynchronous replication can drop the last writes before the failover. For caches this is usually acceptable; for counters or locks it may not be.
- **Memory full with noeviction.** Writes fail with errors. The application must handle `OOM` responses.
- **Clock skew and TTLs.** Redis TTLs run on the server clock. Client-side expiry logic that uses the local clock can disagree with the server.

## Debugging and troubleshooting

1. **Measure hit rate.** Use `INFO stats` (`keyspace_hits` and `keyspace_misses`) to see the ratio over time.
2. **Find big keys.** `redis-cli --bigkeys` samples the keyspace and reports the largest keys by type.
3. **Watch slow commands.** `SLOWLOG GET 10` shows the commands that exceeded the threshold.
4. **Check memory.** `INFO memory` shows used memory, peak memory and fragmentation ratio. A ratio far above 1 means fragmentation.
5. **Trace a stampede.** Count loader calls per key in the application. A count far above one per expiry indicates a missing lock.
6. **Check persistence.** `INFO persistence` shows the last save status and whether a background save is in progress.

## Best practices

- Cache-aside for read-heavy data, with explicit TTLs and jitter.
- Delete on write, and version keys when several writers can race.
- Use locks or coalescing for hot keys, and bounded waits that do not fall through to the source.
- Short timeouts on every Redis call, with a fallback that protects the database.
- Use SCAN, never KEYS.
- Set `maxmemory` and an eviction policy that matches the use: allkeys-lru for caches, noeviction for data that must stay.
- Authenticate, encrypt in transit, and keep Redis on private networks.

## Frequently asked questions

**Is Redis a database?** It can persist data, but it is usually used as a cache, a data-structure server, or a store for data that can be rebuilt. Treat it as a primary store only with a clear durability plan.

**Should I cache query results or objects?** Cache the shape the consumer needs. Caching raw query results couples the cache to the query; caching domain objects couples it to the model. Either can work if the invalidation rule is clear.

**What is a good TTL?** It depends on how stale the data can be. Start from the business requirement, add jitter, and measure hit rate and staleness.

**Does Redis use multiple cores?** Command execution uses one main thread. Other work can use more threads. Run several Redis instances or a cluster to use more cores.

## Interview questions

**Q: Describe cache-aside and its failure modes.**
Read the cache; on a miss, load and fill it with a TTL. On write, update the database and delete the cache entry. The failure modes are stale reads, a slow reader writing an old value after a delete, stampedes on hot keys, and a cache outage that overloads the database. Each has a mitigation: TTLs, versioning, locks or coalescing, and bounded fallbacks.

**Q: Redis is down at peak traffic. What does your service do?**
Choose per use case. Product pages fail open with a bounded database path and a circuit breaker. Rate limiters and security-sensitive stores fail closed or use a local fallback. Short timeouts stop a dead Redis from stalling requests. Recovery is gradual so the returning cache does not cause a stampede.

**Q: Why is single-threaded command execution not a bottleneck?**
Commands are atomic and mostly constant time, so one thread can process a very high rate without locks. The real limits are slow commands, large values and the network.

## Practical assignment

1. Run the lab test in `cache.mjs` against a local Redis server. Change the loader duration to 500 milliseconds and record how many requests time out with the default wait settings. Explain the result.
2. Add a per-key metric that counts loader calls and expose it through a function. Write a test that asserts a single load per expiry under 1,000 concurrent requests.
3. Implement write-path invalidation for a product: update the database, then delete the cache key. Write a test that reads, writes and reads again.
4. Run `SLOWLOG` after a benchmark that includes `KEYS *` on a dataset of 100,000 keys. Replace it with a `SCAN` loop and compare.

## Revision notes

- Redis: in-memory data structures, atomic commands, one main command thread.
- Cache-aside: read cache, load on miss, fill with TTL. On write, update the database and delete the key.
- Stampede: many misses for one key. Fix with a lock (`SET NX PX`), compare-and-delete release, or coalescing.
- TTL with jitter spreads expiries. Eviction policies: allkeys-lru for caches; noeviction for data that must stay.
- Persistence: RDB snapshots and AOF logs reduce loss, but replication is asynchronous.
- Redis down: fail open with a protected database path, or fail closed, per use case. Use short timeouts.
- Never use KEYS in production; use SCAN.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
