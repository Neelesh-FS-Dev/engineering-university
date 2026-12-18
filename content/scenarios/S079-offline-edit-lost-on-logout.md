---
id: S079
title: "Users who log out while offline lose the notes they wrote on the plane"
difficulty: intermediate
module: react-native
scale_assumptions: "Hypothetical: a notes app with a local queue of pending edits; logout clears the local store to protect shared devices; about 1 percent of logouts happen with unsynced edits. Numbers are for this exercise."
status: drafted
---

## Problem

A user writes notes offline, then logs out to switch accounts. The logout clears the local database, including edits that never reached the server. They are gone.

## Constraints

- Logout must still remove personal data from the device.
- Unsynced edits must not be lost or handed to another account.
- The user must be told before anything is deleted.

## Naive approach

Clear all local storage on logout.

## Why it fails

Clearing everything removes data the user has not yet saved to the server, and the app gives no warning. The data is lost without any choice.

## Possible solutions

1. **Block logout with pending edits** and show how many are waiting, with options to sync first or discard deliberately.
2. **Encrypt local data per account**, so logout discards the key and the data becomes unreadable, while a later login of the same account can still recover the edits.
3. **Sync before logout** when the network is available, with a timeout before the prompt.

Use option 1 as the default, with option 3 when online, and option 2 where the threat model needs it. Option 2 needs careful key management, so do not adopt it by default.

## Recommended architecture

- A pending-changes count from the sync queue, checked before logout.
- Logout flow that offers "sync and sign out" and "discard and sign out" with the count shown.
- Local data for each account kept separate.

## Execution flow

1. The user taps sign out with 4 pending edits; the app shows the count and the two options.
2. "Sync and sign out" attempts the queue; success clears the local data.
3. If the device is offline, the user can keep the pending edits and sign out later.

## Trade-offs

- A blocking prompt is an interruption; keep it clear and quick.
- Per-account encryption adds key management and recovery work.

## Edge cases

- **Edits from another account** on a shared device must never sync to the wrong account; key the queue by account ID.
- **Discard** should require a deliberate action.

## Failure recovery

- If sync fails at logout, keep the queue and let the user retry on next login.

## Testing strategy

- Sign out with pending edits; assert the prompt shows the count and nothing is deleted without a choice.
- Sign out with an account switch; assert the queue for the first account is not sent with the second account's token.

## Interview cross-questions

1. Why must the queue be keyed by account? (Answer: otherwise edits can be sent with the wrong identity.)
2. What is the risk of clearing storage silently? (Answer: the user loses work with no chance to save it.)
3. Why not always encrypt per account? (Answer: key management adds failure modes; it is justified only by a specific threat.)
