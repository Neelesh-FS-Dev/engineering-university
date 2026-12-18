---
id: S026
title: "A nightly sync calls a partner API 10,000 times and gets rate limited"
difficulty: intermediate
module: js-ts-internals
scale_assumptions: "Hypothetical: a partner API allows 20 requests per second per key and returns 429 with Retry-After when exceeded; the sync needs 10,000 calls and must finish within 15 minutes. Numbers are for this exercise."
status: drafted
---

## Problem

A job calls `Promise.all` over 10,000 item IDs. The partner's API returns 429 for most of them. The job fails, and the retry runs the same burst again.

## Constraints

- Stay within the partner's limit of 20 requests per second.
- Finish within 15 minutes.
- Failed items must be retried without repeating successful ones.

## Naive approach

```ts
const results = await Promise.all(ids.map((id) => fetchItem(id)));
```

## Why it fails

`Promise.all` starts every request at once. The partner sees a burst of 10,000, returns 429 to most, and the job fails at the first rejection.

## Possible solutions

1. **Bounded concurrency with a rate limiter.** Run a fixed number of requests at a time, and space starts to match the allowed rate. The pattern is in [Lesson L002](/learn/js-ts-internals/event-loop-and-async-execution) (`mapWithLimit`), combined with the token bucket in `src/lib/rate-limit.ts`.
2. **Honour Retry-After.** On 429, wait the given time before the next attempt, and count the wait against the item's retry budget.
3. **Record each result** as it completes, so a failure does not discard the rest.

Use all three. Option 1 prevents most 429s, option 2 handles the rest, and option 3 makes the job restartable.

## Recommended architecture

- A worker with concurrency 5 and a token bucket of 20 per second.
- Per-item status stored in a table: pending, done, failed with reason.
- A final pass retries failed items with a bounded budget.

## Execution flow

1. The job loads pending items and takes tokens from the bucket before each call.
2. A 429 marks the item for retry and pauses the bucket for the Retry-After duration.
3. Done items are never requested again, so a restart resumes cleanly.

## Trade-offs

- Lower concurrency takes longer; at 20 per second, 10,000 calls need about 8.5 minutes, inside the window with margin.
- A shared bucket across several workers is needed if they all use one API key.

## Edge cases

- **Partner rate limit shared with other jobs.** Share the bucket in Redis so the limit is respected across processes.
- **An item that always fails.** Mark it failed after the retry budget; do not block the others.

## Failure recovery

- A crash leaves pending items in the table; the next run continues from them.

## Testing strategy

- Run against a fake server that enforces 20 per second, and assert zero 429s in a 10,000-item run.
- Kill the job at 50 percent and assert the restart calls only the pending items.

## Interview cross-questions

1. Why is `Promise.all` wrong here? (Answer: it starts all calls at once, which ignores the partner's limit.)
2. Why not `p-limit` alone? (Answer: a concurrency limit does not bound the rate; a burst of fast responses still exceeds 20 per second.)
3. What makes the job restartable? (Answer: per-item status, so completed work is never repeated.)
