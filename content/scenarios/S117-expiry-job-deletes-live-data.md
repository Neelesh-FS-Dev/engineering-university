---
id: S117
title: "A cleanup job deletes sessions that were still valid because it compared the wrong timestamp"
difficulty: intermediate
module: databases
scale_assumptions: "Hypothetical: a sessions table with about 3 million rows; the cleanup job runs hourly; the job compares created_at with a 30-day window, but sessions are extended on each use using last_seen_at. Numbers are for this exercise."
status: drafted
---

## Problem

Active users are logged out after 30 days even though they use the app daily. The cleanup job deletes sessions based on creation time, while the session's validity is extended by each use.

## Constraints

- Deletion must remove only sessions that are truly expired.
- The job must be safe to run repeatedly and at any time.
- Expired rows must be removed within a reasonable window.

## Naive approach

Delete rows where `created_at < now() - interval '30 days'`.

## Why it fails

The rule for expiry is the last use plus the window, not the creation. The job used the wrong column, so it removed live sessions.

## Possible solutions

1. **Use the same rule as the authentication check**: delete where `last_seen_at < now() - interval '30 days'`, ideally sharing one function or constant with the check.
2. **Store the expiry time** on the row, updated on use, so both the check and the job compare the same column.
3. **Soft expiry first**: mark sessions as expired and wait a day before deleting, so a bug is recoverable.

Use options 2 and 3 together. Option 2 gives one source of truth; option 3 limits the damage of the next mistake.

## Recommended architecture

- `expires_at` column updated on each use, indexed for the cleanup.
- Cleanup deletes in batches where `expires_at < now()`.
- A test that the check and the cleanup agree on the same session.

## Execution flow

1. A session is used; `expires_at` moves forward.
2. The hourly job deletes in batches of 5,000 where `expires_at` is in the past.
3. A session that was used recently is never selected.

## Trade-offs

- Updating `expires_at` on every request writes more; throttle updates to, say, once per hour per session.
- Batched deletes take longer for large backlogs; keep them small to limit locking.

## Edge cases

- **Clock skew** between application and database: use the database's clock for `now()` in both places.
- **Sessions revoked** before expiry are handled separately ([Scenario S020](/scenarios/S020)).

## Failure recovery

- Logged-out users can sign in again; the damage is inconvenience, but the fix should be quick and the rule tested.

## Testing strategy

- Create a session last used yesterday and created 40 days ago; assert the job keeps it.
- Create a session unused for 31 days; assert the job deletes it.

## Interview cross-questions

1. Why must the job and the check agree? (Answer: if they use different rules, the job can delete what the check would accept.)
2. Why batch deletes? (Answer: a single huge delete holds locks and creates bloat, as in [Scenario S018](/scenarios/S018).)
3. Why use the database clock? (Answer: different application servers can disagree about the time.)
