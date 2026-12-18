---
id: S115
title: "Background sync never runs on some phones, so drafts stay on the device for days"
difficulty: intermediate
module: react-native
scale_assumptions: "Hypothetical: a notes app relies on periodic background sync; some Android manufacturers restrict background work for apps not used recently; about 8 percent of users report unsynced notes. Numbers are for this exercise."
status: drafted
---

## Problem

Background sync depends on the operating system scheduling it. Some devices defer or stop background work for apps the user has not opened recently, so unsynced notes build up.

## Constraints

- Notes must sync as soon as the network is available and the app is used.
- The app must not drain battery.
- Users must see what is pending.

## Naive approach

Schedule sync every 15 minutes in the background.

## Why it fails

The operating system decides whether background work runs. A schedule is a request, and some devices refuse it or delay it for long periods.

## Possible solutions

1. **Sync on foreground and on connectivity change**, which happens when the user is present and the device is online.
2. **Use the platform's scheduler** where it is allowed, as a secondary path, and accept that it is best-effort.
3. **Show pending state** in the UI, so users know what has not synced and can trigger a sync.
4. **Push-triggered sync** where the server can send a silent notification to wake the app, subject to platform limits.

Use option 1 as the reliable path, option 3 for transparency, and options 2 and 4 as best-effort extras.

## Recommended architecture

- Queue flushes on app foreground, on network change, and on a manual "sync now" action.
- A visible pending count with the time of the last successful sync.
- Platform-specific guidance for battery settings in the help screen, written for each manufacturer's documented behaviour.

## Execution flow

1. The user opens the app; the queue flushes immediately.
2. The network returns after a flight; the app flushes on the connectivity event.
3. If sync still fails, the pending indicator shows the count and the last attempt.

## Trade-offs

- Foreground sync depends on the user opening the app; that is the honest limit.
- Manufacturer-specific guidance must be verified and kept current.

## Edge cases

- **Large queues** should flush in batches to avoid long foreground work.
- **Conflicting edits** from another device are handled by the conflict rules in [Project P07](/projects/P07).

## Failure recovery

- Pending notes are never deleted by the sync path; failures keep them in the queue.

## Testing strategy

- Simulate foreground, network change and manual triggers; assert the queue drains each time.
- Assert the pending indicator matches the queue length.

## Interview cross-questions

1. Why are background tasks unreliable? (Answer: the operating system decides when they run, to save battery and resources.)
2. What does the user need to see? (Answer: what has not yet synced, so they can act.)
3. Why never delete queued work on failure? (Answer: it is the only copy of the user's edits until the server accepts it.)
