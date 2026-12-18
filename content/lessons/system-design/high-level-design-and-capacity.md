---
id: L017
slug: high-level-design-and-capacity
module: system-design
order: 1
day: 18
title: "High-level design, capacity estimation and consistent hashing"
summary: "How to turn a vague product request into a design: clarify requirements, estimate traffic and storage with explicit arithmetic, pick components with reasons, and shard data with consistent hashing. The hash ring is implemented and measured in src/lib/hash-ring.ts."
difficulty: advanced
prerequisites: [L008, L011, L012]
tags: [system-design, capacity, estimation, sharding, consistent-hashing, scalability, trade-offs, requirements]
related: [L011, L013, L020]
status: drafted
quiz:
  - question: "Why does simple modulo sharding (hash(key) mod N) hurt when a node is added?"
    options:
      - "It makes keys slower to read."
      - "Changing N remaps almost every key, so almost all cached or stored data must move."
      - "It requires a special database."
      - "It ignores the key entirely."
    answer: 1
    explanation: "With modulo, hash(key) mod 4 and hash(key) mod 5 disagree for most keys. Consistent hashing moves only about 1/N of keys when the number of nodes changes."
  - question: "What is the main purpose of virtual nodes in consistent hashing?"
    options:
      - "To encrypt the ring."
      - "To spread each physical node over many ring positions, so the load is even and a failed node's load is shared."
      - "To remove the need for a hash function."
      - "To store replicas of the key."
    answer: 1
    explanation: "With one point per node the arcs are uneven: the measured split was 72.7% on one node with a single point each. Many points per node smooth the distribution."
  - question: "300 million sessions a day, spread evenly across the day, is about how many per second on average?"
    options:
      - "About 3,500 per second."
      - "About 35,000 per second."
      - "About 300 per second."
      - "About 3 million per second."
    answer: 0
    explanation: "300,000,000 / 86,400 seconds is about 3,472 per second. Peak load is higher; a 3x peak factor gives about 10,000 per second."
interview:
  - question: "Walk through how you would design a URL shortener for 100 million new links a month."
    level: intermediate
    answer: "Clarify first: read-to-write ratio, link lifetime, custom aliases, analytics, and latency targets. Then estimate: 100 million writes a month is about 40 writes per second on average; with a 100:1 read ratio, reads are about 4,000 per second, peaking higher. Storage per link is about 500 bytes, so 100 million links a month is about 50 GB a month and 600 GB a year. Use a key-generation service (or base62 of a counter) for short codes, a key-value store for the mapping, a cache for hot links, and a CDN or edge for redirects. Shard the key-value store by the short code with consistent hashing, and replicate for availability."
    signal_source: author
    follow_ups:
      - "How do you generate short codes without collisions across servers?"
      - "What changes if analytics must be real time?"
  - question: "How do you decide where to put a cache in a system?"
    level: intermediate
    answer: "Find the read path that dominates cost or latency, and the data that is read often and changes rarely or can be stale for a bounded time. Put the cache in front of that read, sized from the hit rate you need, which is set by the working set size and the request distribution. Measure the hit rate and the load saved on the source. Do not cache data that must be strongly consistent unless the invalidation path is designed first."
    signal_source: author
    follow_ups:
      - "How do you estimate the cache size?"
      - "When does a cache make latency worse?"
  - question: "How do you handle a hot key in a sharded system?"
    level: advanced
    answer: "A hot key sends most of its traffic to one shard, so adding shards does not help. Options: cache the hot key in the application or at the edge for a short time; replicate reads of the key across several replicas or copies (for example key#1..key#N, reads pick one at random and writes fan out); or split the value into parts. Detect hot keys with per-key counters or sampling, and act before the shard saturates. Each option trades freshness or write cost for read capacity."
    signal_source: author
    follow_ups:
      - "How do writes to a replicated hot key stay consistent?"
      - "How do you detect a hot key quickly?"
references:
  - title: "Amazon's Dynamo"
    source: Werner Vogels (All Things Distributed)
    url: https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html
    type: article
    difficulty: advanced
    why: "A production system that uses consistent hashing with virtual nodes and replication."
  - title: "Using load shedding to avoid overload"
    source: AWS Builders' Library
    url: https://aws.amazon.com/builders-library/using-load-shedding-to-avoid-overload/
    type: article
    difficulty: advanced
    why: "Why rejecting work early keeps a service healthy, and how to decide what to shed."
  - title: "Amazon Builders' Library"
    source: Amazon Web Services
    url: https://aws.amazon.com/builders-library/
    type: article
    difficulty: intermediate
    why: "A collection of articles on how large services are built and operated, including capacity and failure design."
  - title: "Introduction (Site Reliability Engineering)"
    source: Google SRE Book
    url: https://sre.google/sre-book/introduction/
    type: book
    difficulty: beginner
    why: "The reliability goals and error budgets that set the non-functional requirements."
  - title: "System Design Primer"
    source: GitHub (donnemartin)
    url: https://github.com/donnemartin/system-design-primer
    type: repo
    difficulty: beginner
    why: "A broad, open collection of design patterns and estimation exercises for practice."
  - title: "Designing Data-Intensive Applications"
    source: Martin Kleppmann (O'Reilly)
    url: https://dataintensive.net/
    type: book
    difficulty: advanced
    why: "Partitioning, replication and the trade-offs behind each design decision in this lesson."
---

## What is it

High-level design is the process of choosing the main components of a system and how data flows between them, before any code is written. Capacity estimation puts numbers on the load and the storage, so that choices are made against real magnitudes. Consistent hashing is one technique for spreading data across nodes so that adding or removing a node does not move everything.

## Why does it exist

Most system design failures are sizing failures or unstated assumptions: a database that is fine at 100 requests a second and collapses at 10,000, a cache sized for a working set that does not fit, or a design that assumes one region when users are everywhere. Writing the numbers down makes the assumptions visible, and it turns "scale it" into specific decisions.

## Prerequisites

- You should understand databases, indexes and storage costs ([Lesson L008](/learn/databases/sql-nosql-and-storage-internals)).
- Caching and its invalidation trade-offs are in [Lesson L011](/learn/redis-caching/redis-caching-strategies-and-stampedes).
- You should know API boundaries and error contracts ([Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting)).

## How it works internally

**Requirements first.** Split them into functional (what the system does) and non-functional (latency, availability, durability, consistency, cost). Ask for the numbers that drive design: users, requests per user, read-to-write ratio, object size, retention, peak factor and latency targets. Write the assumptions down; they will be wrong, and the design should show which ones matter most.

**Estimation.** Work in orders of magnitude and keep the arithmetic visible. A day has 86,400 seconds, so a daily total divided by 86,400 gives an average rate. Peak is usually 2 to 5 times the average; a 3x factor is a common starting point. Storage is records times size times retention, and replication multiplies it.

**Components.** A typical design has clients, a load balancer or gateway, stateless application servers, a cache, a primary store, asynchronous workers and a queue, and object storage for large blobs. Each component should be there for a stated reason: a queue because work can be deferred, a cache because a read is hot, a replica because a read must scale or the store must survive a failure.

**Partitioning.** When one store cannot hold the data or serve the rate, split it. Modulo hashing is simple, but when the node count changes, almost every key moves. Consistent hashing places each node at many points on a ring and assigns each key to the next point clockwise. Adding a node takes over only the keys that fall on its new points.

**Virtual nodes.** With one point per node, the arcs between points are uneven. In the lab measurement with four nodes and one point each, one node owned 72.7% of 100,000 keys. With 150 points per node, the split was 21.7%, 27.5%, 27.3% and 23.5%.

**Replication.** Each partition is stored on several nodes. A write can be acknowledged after one or a quorum of replicas have it; reads from a replica may be stale. Those choices are the consistency trade-off, and they should be stated per data type.

## Step-by-step execution flow

A design review for a link shortener:

1. Clarify: 100 million links created per month, read-to-write 100:1, links never expire, latency under 100 ms for redirects.
2. Estimate writes: 100,000,000 divided by about 2,600,000 seconds a month is about 40 writes per second on average.
3. Estimate reads: 100 times the writes is about 4,000 redirects per second; at a 3x peak, about 12,000.
4. Estimate storage: about 500 bytes per link, so 50 GB a month and about 600 GB a year before replication.
5. Choose components: edge cache for redirects, key-value store sharded by short code, a key generator for codes, and a worker for analytics.
6. Check the design against the numbers: 12,000 reads per second is a load a cache can serve from a few nodes, while the store only sees misses.

## Architecture

```mermaid
flowchart LR
  U[Users] --> CDN[Edge cache: redirects]
  CDN -->|miss| API[Redirect service: stateless]
  API --> C[(Cache: hot links)]
  API --> KV[(Key-value store: sharded by code, replicated)]
  API -->|click event| Q[Queue]
  Q --> A[Analytics workers]
  KG[Key generator] --> API
```

Each component is there for one reason, and each reason has a number behind it: hit rate for the cache, shard count for the store, and queue depth for analytics.

## Real-world analogy

Planning a city's water supply. You estimate how many people will live there and how much each uses, add a margin for peak days, and decide how many reservoirs and pipes you need. Consistent hashing is a rule for which district each reservoir serves, chosen so that opening a new reservoir only re-routes the pipes near it, not the whole network.

## Practical example

The hash ring is `src/lib/hash-ring.ts`, tested in `tests/hash-ring.test.ts` (5 tests). The measurements below come from 100,000 keys of the form `user:<n>`:

| Setup | Share per node (a, b, c, d) |
|---|---|
| 1 virtual node per server | 72.7%, 6.4%, 17.2%, 3.7% |
| 100 virtual nodes per server | 21.6%, 28.9%, 27.5%, 21.9% |
| 150 virtual nodes per server | 21.7%, 27.5%, 27.3%, 23.5% |

| Change | Keys moved | Ideal |
|---|---|---|
| Add a fifth node to four (150 points each) | 21.6% | 20% |
| Remove one of four nodes (150 points each) | 27.3% | 25% |

Modulo hashing would move about 80% of keys when going from four nodes to five. The ideal for consistent hashing is 1/(N+1) on add and 1/N on remove. The remaining excess comes from the finite number of points.

## Production-level code examples

Sizing a cache from its working set, the step most often skipped:

```ts
// Inputs from measurement, not guesses.
const requestsPerSec = 12_000;        // peak redirect rate
const hitRateTarget = 0.98;           // what the store can absorb
const storeMaxQps = 500;              // per shard, measured

const missesPerSec = requestsPerSec * (1 - hitRateTarget); // 240
const shardsNeeded = Math.ceil(missesPerSec / storeMaxQps); // 1 (before replication headroom)

const workingSetLinks = 5_000_000;    // links accounted for 98% of reads last week
const bytesPerEntry = 200;
const cacheGb = (workingSetLinks * bytesPerEntry) / 1e9;   // 1 GB, plus overhead
```

The point of the code is that each number is named and sourced. Change one and the design changes visibly.

## Trade-offs

- **Simplicity versus scale.** A single database is simplest and handles a surprising load. Sharding adds routing, rebalancing and cross-shard queries.
- **Cache freshness versus hit rate.** Longer TTLs raise the hit rate and the staleness.
- **Replication factor versus cost and latency.** More replicas improve durability and read capacity, at storage and write-latency cost.
- **Consistent hashing versus range partitioning.** Consistent hashing spreads keys evenly and moves few on change, but range scans across keys are not possible. Range partitioning supports scans but needs rebalancing work.

## Performance implications

- Measure the cache hit rate; a cache at 80% hit rate sends one request in five to the store, which may be the real bottleneck.
- Fan-out multiplies load: one write to a timeline with a million followers is a million writes. Plan for the largest case, not the average.
- Network hops add latency; each component on the read path should have a latency budget.
- Estimate in orders of magnitude first. Precision beyond two significant figures rarely changes the design.

## Security considerations

- Capacity planning includes abuse. A redirect service open to the internet needs rate limits sized from the expected peak plus an attack margin (see [Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting)).
- Short codes are guessable if sequential. Use random or non-enumerable codes where links are private.
- Data placement decides who can see what. Multi-region replication must respect data residency rules.

## Scalability considerations

- Scale the read path with caches and replicas first; it usually dominates.
- Keep application servers stateless so they scale by adding instances.
- Shard data by the key that most queries use; cross-shard queries are the cost of sharding.
- Plan rebalancing before the first shard is full. Consistent hashing reduces the amount of data that moves.

## Common mistakes

- **Skipping the numbers.** The design then cannot be checked against the requirement.
- **Modulo sharding.** Adding a node moves almost everything.
- **One virtual node per server.** The load is uneven.
- **Designing for average load.** Peaks cause the outages.
- **Adding components without a reason.** Each one adds failure modes and cost.
- **Ignoring hot keys.** One key can overload a shard that looks healthy on average.

## Edge cases and failure scenarios

- **Node failure.** Its keys move to the next nodes on the ring. If replication is one copy, the data on the failed node is unavailable until it is restored.
- **Hot key.** One shard saturates while others are idle. Replicate the key, cache it at the edge, or split its value.
- **Cache stampede after a restart.** An empty cache sends all traffic to the store at once. Warm the cache or limit concurrency (see Lesson L011).
- **Ring membership disagreement.** Two servers with different node lists route the same key to different nodes. Distribute membership through one source of truth.
- **Counting error in an estimate.** A factor of ten in one input changes the design. Recheck the largest inputs first.

## Debugging and troubleshooting

1. **Check the load per shard.** A single hot shard points to key skew, not total capacity.
2. **Check the cache hit rate over time.** A falling rate after a deploy often means keys changed format.
3. **Compare estimates with metrics.** Record the actual peak and storage growth, and update the assumptions.
4. **Find the slowest component on the read path.** Use distributed tracing, with one span per hop, to see where time goes.
5. **Verify the ring.** Given a sample of keys, check that every server computes the same owner.

## Best practices

- Write requirements and numbers before components.
- Keep estimates in orders of magnitude, show the arithmetic, and name the assumptions.
- Size for peak, and state the peak factor.
- Put every component on the design with its reason.
- Use consistent hashing with enough virtual nodes for even load.
- Plan for hot keys and for failures of a single node.
- Revisit the estimate when measurements arrive.

## Frequently asked questions

**How do I start a design interview question?** Ask clarifying questions about users, traffic, read and write mix, latency and durability. Then estimate before drawing anything.

**How many virtual nodes should I use?** Enough for the load to be even within your tolerance. Measure: 100 to 200 per server is common, and the measurement above shows the difference between 1 and 150.

**Is consistent hashing the same as a hash table?** No. It maps keys to nodes in a changing set of nodes with minimal movement; a hash table maps keys to buckets in one process.

**Should I shard early?** Usually not. Sharding adds complexity that a single well-tuned database may avoid for a long time.

## Interview questions

**Q: Design a URL shortener for 100 million new links a month.**
Clarify the read-write ratio and latency. Estimate about 40 writes per second on average and about 4,000 reads per second, peaking higher. Storage is about 600 GB a year before replication. Use an edge cache for redirects, a sharded key-value store with consistent hashing, a key generator, and a queue for analytics.

**Q: How do you choose where to put a cache?**
On the read path that dominates cost or latency, for data that can tolerate bounded staleness. Size it from the working set and the hit rate you need, and measure the hit rate.

**Q: How do you handle a hot key?**
Cache it near the caller, replicate reads across copies, or split the value. Detect it with per-key counters, and act before a shard saturates.

## Practical assignment

1. Run `npx vitest run tests/hash-ring.test.ts`. Change the virtual-node count to 1 and to 500 and record the distribution.
2. Write a one-page design for a chat application with 10 million daily users. Include the estimates, the components and the shard key.
3. Add a `weight` to each node in the ring so a larger server gets proportionally more points. Test that a node with double the weight receives about double the keys.
4. Take one estimate from your own work and check it against measured data. Write down which assumption was furthest off.

## Revision notes

- Requirements first: functional and non-functional, with numbers.
- Average per second = daily total / 86,400. Size for peak, often 3x.
- Storage = records x size x retention, times replication.
- Each component needs a reason tied to a number.
- Modulo hashing moves almost every key when the node count changes.
- Consistent hashing with virtual nodes moves about 1/N of keys and spreads load evenly.
- Hot keys need separate handling: cache, replicate or split.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
