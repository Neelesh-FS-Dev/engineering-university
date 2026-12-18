---
id: S036
title: "A celebrity's post takes ten minutes to reach its followers"
difficulty: advanced
module: system-design
scale_assumptions: "Hypothetical: 300 million users; some accounts have 20 million followers; fan-out on write processes about 50,000 feed inserts per second; a single post from a large account would need 20 million inserts. Numbers are for this exercise."
status: drafted
---

## Problem

Feed fan-out writes each post into every follower's feed list. A post from a large account enqueues 20 million inserts, and the workers take ten minutes to clear them, so followers see it late and other posts queue behind it.

## Constraints

- Most posts reach followers within seconds.
- A large account must not starve the queues for everyone else.
- Feed reads must stay fast.

## Naive approach

Fan out on write for every account, using one queue.

## Why it fails

Write amplification grows with follower count. One large post dominates the queue, and head-of-line blocking delays ordinary posts.

## Possible solutions

1. **Hybrid fan-out.** Fan out on write for accounts below a follower threshold; for large accounts, store the post once and merge it into feeds at read time.
2. **Separate queues** by follower band, so a large fan-out cannot block small ones.
3. **Batching and rate control** on the fan-out workers, with per-post progress.

Use option 1 as the design and options 2 and 3 for operations. The trade-off is covered in [Scenario S019](/scenarios/S019).

## Recommended architecture

- Post service writes the post and publishes an event.
- Small-account fan-out workers append IDs to follower feeds.
- Feed read merges the precomputed list with recent posts from followed large accounts.

## Execution flow

1. A small account posts; its 300 followers receive the ID within seconds.
2. A large account posts; the write is stored once and no fan-out runs.
3. A follower's feed read merges the stored list with the large accounts they follow, sorted by time.

## Trade-offs

- Read-time merging costs work for users who follow many large accounts.
- The threshold must be tuned; a threshold that is too low makes reads expensive for everyone.

## Edge cases

- **An account crosses the threshold** during a fan-out. Let the in-flight fan-out finish; apply the new rule to subsequent posts.
- **Deleted posts** must be removed from feed lists or filtered at read time.

## Failure recovery

- Fan-out workers are idempotent per post and follower, so a restart is safe.
- A lagging queue is visible on a dashboard with the oldest unprocessed post age.

## Testing strategy

- Simulate one large post and one small post concurrently; assert the small post reaches its followers before the large fan-out completes.
- Assert read-time merge returns the same ordering as fan-out for a mixed follower set.

## Interview cross-questions

1. Why is fan-out on write expensive for celebrities? (Answer: the cost is proportional to follower count, per post.)
2. What is head-of-line blocking here? (Answer: a long job at the front of a shared queue delays every job behind it.)
3. How do you choose the threshold? (Answer: from measured fan-out cost and read cost at the expected follow patterns.)
