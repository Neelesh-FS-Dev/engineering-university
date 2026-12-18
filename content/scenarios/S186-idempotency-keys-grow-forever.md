---
id: S186
title: "The idempotency table has 900 million rows and its index no longer fits in memory, so every write is slow"
difficulty: intermediate
module: api-backend-architecture
scale_assumptions: "Hypothetical: every write request stores an idempotency key and response for 90 days; about 10 million writes a day; keys are never removed. Numbers are for this exercise."
status: drafted
---

## Problem

The idempotency table grew without a retention rule. Its primary index no longer fits in memory, so every write must read the index from disk, and write latency rose across the whole API.

## Constraints

- Retries within the retention window must still return the original result.
- Keys must be removed when they are no longer needed.
- The cleanup must not lock the table.

## Naive approach

Add memory to the database.

## Why it fails

More memory delays the problem but the table keeps growing forever. The index grows with it.

## Possible solutions

1. **Retention policy** that defines how long a key must be honoured, typically the longest a client could reasonably retry, and deletes keys older than that.
2. **Partition by time** so old keys are removed by dropping a partition rather than deleting rows, as in [Scenario S019](/scenarios/S019).
3. **Store responses separately** from keys, so the hot index holds only small fixed-size values.
4. **Keep the key index small** with a hash of the key where the key is long.

Use options 1 and 2 together. Option 3 and 4 reduce the size of what is hot.

## Recommended architecture

- Key table partitioned by day, with a retention of seven days.
- Expired partitions dropped by a scheduled job.
- Responses stored with a size limit.

## Execution flow

1. A write stores its key in today's partition.
2. Lookups check recent partitions only, which fit in memory.
3. The daily job drops the partition past retention.

## Trade-offs

- Retention must be longer than any client's retry window; choose it with the client teams.
- A key used after retention is treated as new, which can repeat a write; the rule must be communicated.

## Edge cases

- **Keys reused by a buggy client** after the window produce a second write; the product must accept this risk knowingly.
- **Partitions** need a future partition created in advance, or writes fail.

## Failure recovery

- If the table is oversized, the team copies recent keys into a new partitioned table and switches over in a planned window.

## Testing strategy

- Assert a retry within the window returns the original response.
- Assert the cleanup drops partitions and not individual rows.

## Interview cross-questions

1. Why must keys expire? (Answer: they exist to protect retries, and retries stop being plausible after a while.)
2. Why partition by time? (Answer: dropping a partition is quick and leaves no dead rows to vacuum.)
3. What is the risk of expiry? (Answer: a key used after expiry is treated as new, so the retention must cover real retries.)
