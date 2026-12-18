---
id: S024
title: "A user changes their display name and still sees the old one on some pages"
difficulty: intermediate
module: redis-caching
scale_assumptions: "Hypothetical: 1 million user profiles; profile data cached for 10 minutes in Redis and in the application; the name appears on 12 pages and in comments. Numbers are for this exercise."
status: drafted
---

## Problem

A user changes their name. The profile page updates, but comments they wrote, the header and a list of team members still show the old name for up to ten minutes. Support tickets say the change "didn't save".

## Constraints

- A user's own change should be visible to them immediately.
- Other users can see the change within seconds.
- Invalidation must not be needed for every cached derivative separately.

## Naive approach

Wait for the TTL to expire.

## Why it fails

Ten minutes of staleness is visible and confusing, especially for the person who made the change. Several cached copies exist: the profile cache, a comment cache, and an in-process cache on each instance, so they expire at different times.

## Possible solutions

1. **Invalidate by key on write.** The profile update deletes the profile key. The next read repopulates it. Derived caches that include the name need their own deletion, which is easy to miss.
2. **Version the key.** Cache keys include a profile version: `profile:42:v7`. A write increments the version, so old entries are never read again and expire on their own.
3. **Read-your-writes for the author.** After a user's own change, serve their session from the database for a short window, so they see the change at once.

Use option 2 for shared derivatives and option 3 for the author's view. Option 1 is the simplest but needs the full list of derivatives.

## Recommended architecture

- Profile version in the database, incremented on write.
- Cache keys carry the version; readers request the version from the profile row or a small version key.
- Per-instance in-process caches are removed or kept under one second.

## Execution flow

1. The user saves a new name; the version becomes 8.
2. Readers look up version 8 and miss the old entries, so they load the new profile.
3. Old entries (version 7) expire without any deletion.

## Trade-offs

- Versioned keys create more entries until they expire; keep TTLs short.
- Reading the version on every request adds a lookup; put it in the same cache as the profile.

## Edge cases

- **Race between a write and a read** that loads the old version just before the write. The reader caches version 7 under version 7's key, which is harmless because readers ask for version 8 next.
- **Deleted profile.** Set a tombstone version so stale copies are not served.

## Failure recovery

- If version lookups fail, fall back to the database read for the profile, accepting the extra load.

## Testing strategy

- Update a name, then assert the author and another user both see the new name on every page within the target time.
- A race test with concurrent reads and a write, asserting no read returns the old version after the write committed.

## Interview cross-questions

1. Why is invalidation by key error-prone? (Answer: every derived cache must be found and deleted; one missed copy is stale.)
2. How does versioning avoid deletes? (Answer: the new version has new keys; old keys are never requested again.)
3. What is read-your-writes? (Answer: a user always sees their own latest change, even if others still see older data.)
