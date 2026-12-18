---
id: S089
title: "A user adds an address and it disappears from the list for a few seconds"
difficulty: intermediate
module: api-backend-architecture
scale_assumptions: "Hypothetical: the address list is read through a cache with a 30 second TTL; the write goes to the database and returns 201; the list refetch happens immediately after. Numbers are for this exercise."
status: drafted
---

## Problem

After saving a new address, the list briefly shows the old set, then the new address appears. Users think the save failed and add it again, creating duplicates.

## Constraints

- A user's own change should appear immediately in their view.
- The cache must keep working for other reads.
- Duplicate submissions must be prevented.

## Naive approach

Wait 30 seconds before refetching.

## Why it fails

The wait is arbitrary and makes the app feel broken. The user sees the stale list during the wait, and the cache is not the only issue; the refetch may still read the old value.

## Possible solutions

1. **Invalidate the cache key** on write, so the next read repopulates it with the new data.
2. **Optimistic update in the client** that shows the new address with a pending marker, replaced by the server's version on success.
3. **Return the saved resource** from the write and insert it into the client's cache directly.
4. **Idempotency key on the create**, so a second tap returns the original address ([Scenario S014](/scenarios/S014)).

Use options 1 and 4 for correctness, and option 2 or 3 for immediacy. Option 1 alone can still race with a read that started before the write.

## Recommended architecture

- Write invalidates the cache key; reads use the version pattern from [Scenario S024](/scenarios/S024) if derived views exist.
- Client shows the saved item from the write response.
- Create requests carry an idempotency key.

## Execution flow

1. The user saves; the server writes and invalidates the cache key.
2. The response contains the new address; the client inserts it into its list at once.
3. A background refetch confirms the list.

## Trade-offs

- Optimistic UI needs rollback if the write fails.
- Invalidation on write adds a delete per write, which is cheap.

## Edge cases

- **A read that started before the write** can repopulate the cache with the old list; the version approach handles this.
- **Multiple tabs** will show the change only after refetch; broadcast an event where it matters.

## Failure recovery

- If invalidation fails, the TTL limits staleness; alert on invalidation errors.

## Testing strategy

- Save an address and assert the list shows it on the next read without waiting for the TTL.
- Tap save twice; assert one address exists.

## Interview cross-questions

1. Why is waiting for the TTL poor UX? (Answer: the user sees their own change missing and repeats the action.)
2. What is the race with invalidation? (Answer: a read that began before the write can store the old value after the invalidation.)
3. Why return the saved resource? (Answer: the client can show the truth without another read.)
