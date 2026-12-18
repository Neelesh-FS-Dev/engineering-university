---
id: S187
title: "A customer search returns results from only three of the eight database shards after one shard times out, and nobody is told"
difficulty: advanced
module: databases
scale_assumptions: "Hypothetical: customer data is sharded across eight databases; search fans out to all shards and merges results; one shard times out under load; the merge ignores failed shards. Numbers are for this exercise."
status: drafted
---

## Problem

When one shard is slow, the search returns a partial list with no indication. Customers who live on that shard are missing from results, and support cannot find them.

## Constraints

- Partial results must never look complete.
- Searches must stay fast when all shards are healthy.
- Users need a way to retry when a shard is down.

## Naive approach

Ignore failed shards and merge the rest.

## Why it fails

A silent partial result looks like a complete one. The user has no way to know that data is missing.

## Possible solutions

1. **Return partial results with a flag** listing which shards did not respond, and show the user that the result is incomplete.
2. **Fail the search** when a shard is unavailable and the user asked for an exact result, with a clear error.
3. **Shard timeouts and retries** with a short per-shard budget, so one slow shard does not stall the rest.
4. **Route lookups by key** where the query includes the shard key, so only one shard is involved.

Use options 1 and 3 together for broad searches, option 4 wherever the query can name the shard, and option 2 for exact lookups.

## Recommended architecture

- Fan-out with per-shard timeouts and retries within a budget.
- Response includes `complete: false` and the missing shard list when any shard fails.
- Search UI shows a notice and a retry action.

## Execution flow

1. The search fans out to eight shards with a 500 ms budget each.
2. Seven respond; the eighth times out; the response includes the results and the missing shard.
3. The UI tells the user the results are incomplete and offers a retry.

## Trade-offs

- Showing partial results can confuse users; the notice must be clear.
- Fan-out is limited by the slowest shard unless timeouts are used.

## Edge cases

- **Pagination across shards** must handle missing shards consistently between pages.
- **Counts** from partial results must be labelled as partial.

## Failure recovery

- A shard's health is monitored, and its searches are routed to a replica when one exists.

## Testing strategy

- Make one shard time out; assert the response is marked incomplete and lists that shard.
- Assert an exact lookup fails when its target shard is down.

## Interview cross-questions

1. Why is a silent partial result harmful? (Answer: the user believes the result is complete and acts on missing data.)
2. What does a shard key buy? (Answer: queries that name the key touch one shard instead of all of them.)
3. When should a search fail instead of returning partial results? (Answer: when the user needs an exact answer, such as a legal check.)
