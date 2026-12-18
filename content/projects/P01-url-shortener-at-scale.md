---
id: P01
title: "URL shortener at scale"
difficulty: intermediate
modules: [system-design, redis-caching, databases, api-backend-architecture]
summary: "Build a link shortener that creates 40 links a second on average, serves 12,000 redirects a second at peak, and keeps every link for life."
status: drafted
---

## Problem

Build a service that turns long URLs into short codes and redirects visitors. Links never expire. Analytics must show clicks per link with a delay of no more than a minute.

## Requirements

- Functional: create a link (optionally with a custom alias), redirect by code, show click counts.
- Scale: 100 million new links a month, a 100:1 read-to-write ratio, peak redirects three times the average (about 12,000 a second). Estimates follow [Lesson L017](/learn/system-design/high-level-design-and-capacity).
- Latency: redirects under 100 ms at the 95th percentile.
- Durability: a link that was created must never disappear.

## Architecture

- Edge cache for redirects, backed by a Redis cache for hot codes ([Lesson L011](/learn/redis-caching/redis-caching-strategies-and-stampedes)).
- A stateless redirect service and a create service behind a gateway with rate limits ([Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting)).
- Key-value storage sharded by code with consistent hashing, using the ring in `src/lib/hash-ring.ts`.
- Click events go to a queue; a worker aggregates counts per minute.

## Key decisions to record

- Code generation: a counter encoded in base 62 is collision-free; random codes need a uniqueness check. Justify the choice, including whether codes must be unguessable.
- Alias conflicts: create with a conditional insert, so two users cannot claim one alias.
- Cache invalidation: links are immutable, so caching is simple; state why this matters.

## Milestones

1. A single-node service with a relational table and the create and redirect endpoints.
2. A load test that reaches your target redirect rate, with the cache hit rate measured.
3. Sharding by code, with a test that adding a shard moves only about 1/N of codes.
4. Click analytics through a queue, with idempotent aggregation.

## Tests to write

- Alias conflict: two concurrent creates for the same alias produce one link.
- Redirect for an unknown code returns 404 without a database write.
- Shard movement test (see `tests/hash-ring.test.ts` for the pattern).
- A load test that fails if p95 redirect latency exceeds 100 ms.

## Definition of done

The load test passes at the target rate, every decision above is written in a one-page design note, and a failed shard can be replaced without losing links.

## Extensions

Custom domains, link expiry as an option, and per-country analytics.
