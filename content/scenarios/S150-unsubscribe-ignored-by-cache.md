---
id: S150
title: "Customers who unsubscribed from marketing keep receiving campaigns for a day because the preference cache was not cleared"
difficulty: intermediate
module: redis-caching
scale_assumptions: "Hypothetical: marketing preferences are cached for 24 hours; unsubscribes are written to the database; a campaign reads the cached preferences when it sends. Numbers are for this exercise."
status: drafted
---

## Problem

A customer unsubscribes, then receives a campaign the same day. The unsubscribe was saved, but the campaign job read the cached preference, which still said subscribed.

## Constraints

- Unsubscribe must take effect immediately and everywhere.
- Legal opt-out rules require prompt honouring.
- Cache performance must remain for normal reads.

## Naive approach

Shorten the cache lifetime to a few minutes.

## Why it fails

A short TTL narrows the window but does not guarantee it, and a campaign can still read a stale value during a send. The rule must be exact, not probable.

## Possible solutions

1. **Invalidate on write**: the unsubscribe deletes the cached preference, so the next read loads the new value.
2. **Read the source of truth for sends**: the campaign checks each recipient's current preference in the database immediately before sending, bypassing the cache.
3. **Suppression list** that is checked at send time and updated synchronously on unsubscribe.

Use options 2 and 3 for sending, which is where the rule applies, and option 1 for general reads.

## Recommended architecture

- Unsubscribe writes the database and writes a suppression record in the same transaction.
- Campaign send checks the suppression list for every recipient at send time.
- Cached preferences are used only for display.

## Execution flow

1. The customer unsubscribes; the suppression record is written in the same transaction as the preference.
2. The campaign job builds its recipient list and checks suppression before each send.
3. The customer receives nothing after the unsubscribe was saved.

## Trade-offs

- A database check per recipient adds load; batch it.
- Suppression lists need the same care as the preferences themselves.

## Edge cases

- **Campaigns already queued** before the unsubscribe must still check at send time, not at queue time.
- **Resubscribe** must remove the suppression record and be recorded with consent evidence.

## Failure recovery

- A message sent after an unsubscribe is reported to the compliance process with the timestamps of both events.

## Testing strategy

- Unsubscribe, then run a campaign with the cache warm; assert no message is sent to that customer.
- Assert the suppression check runs at send time for queued campaigns.

## Interview cross-questions

1. Why is a short TTL not enough for opt-outs? (Answer: it makes staleness less likely, not impossible, and the rule requires that it never happens.)
2. Why check at send time? (Answer: the decision that matters is the one made when the message goes out.)
3. Why write suppression in the same transaction? (Answer: otherwise the preference and the suppression can disagree.)
