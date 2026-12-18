---
id: S104
title: "A subscription is shown as cancelled after it was reactivated, because the cancellation event arrived last"
difficulty: advanced
module: microservices-events
scale_assumptions: "Hypothetical: a billing provider sends subscription events; events for one subscription can arrive out of order by up to a minute; the subscriber service processes each event as it arrives. Numbers are for this exercise."
status: drafted
---

## Problem

A customer cancels, then reactivates within a minute. The provider sends both events, but the older cancellation arrives last. The service sets the subscription to cancelled, and the customer loses access they paid for.

## Constraints

- The final state must match the provider's latest state, regardless of arrival order.
- Duplicate deliveries must still be harmless.
- The handling must not block other subscriptions.

## Naive approach

Apply each event as it arrives.

## Why it fails

Arrival order is not event order. The last write wins, and the last write here is the stale event.

## Possible solutions

1. **Compare event timestamps or sequence numbers** with the stored version, and ignore events older than the one applied.
2. **Fetch the current state** from the provider when an event arrives, rather than trusting the event's payload as the latest truth.
3. **Serialise per subscription** using a queue keyed by subscription ID, so events for one subscription are processed in arrival order and the version check catches the rest.

Use options 1 and 2 together. Option 2 is the most reliable when the provider's API is cheap to call. Option 3 keeps per-subscription work ordered.

## Recommended architecture

- Each subscription row stores the last applied event version.
- The handler ignores events with a version less than or equal to the stored one.
- For events that change access, the handler refreshes the subscription from the provider before applying.

## Execution flow

1. The reactivation event (version 12) arrives first and is applied.
2. The older cancellation (version 11) arrives; its version is lower than stored, so it is ignored.
3. Access stays active, matching the provider.

## Trade-offs

- Refetching on every event adds calls; apply it to access-changing events only.
- Versions must come from the provider; if they do not, use the event timestamp with care.

## Edge cases

- **Equal versions** from a duplicate delivery are ignored, which is correct.
- **Events for a deleted subscription** need a rule for what to do with later events.

## Failure recovery

- A daily reconciliation compares subscription states with the provider for any mismatch.

## Testing strategy

- Deliver the same events in reverse order; assert the final state equals the provider's latest.
- Deliver a duplicate; assert no change.

## Interview cross-questions

1. Why does arrival order not equal event order? (Answer: deliveries are retried and routed independently.)
2. Why ignore an older version? (Answer: applying it would move the state backwards.)
3. When is refetching better than trusting the payload? (Answer: when the provider's current state is the source of truth and the events may be stale.)
