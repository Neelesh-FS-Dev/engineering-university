---
id: S101
title: "Subscribers miss updates for a few seconds whenever a Redis connection drops"
difficulty: intermediate
module: redis-caching
scale_assumptions: "Hypothetical: a Redis pub/sub channel carries price updates to 20 gateway instances; connections drop a few times a day for a few seconds each; pub/sub messages are not stored. Numbers are for this exercise."
status: drafted
---

## Problem

Price updates published during a dropped connection are simply gone. Gateways that were disconnected show old prices until the next update for each product, which can be hours.

## Constraints

- Subscribers must reach the current state after any gap.
- Live updates must still arrive with low latency.
- The design must not require a full reload on every reconnect.

## Naive approach

Assume the connection is reliable and rely on pub/sub.

## Why it fails

Redis pub/sub is fire-and-forget: a message is delivered only to connected subscribers at the time it is published. A disconnected subscriber has no record of what it missed.

## Possible solutions

1. **Store the current state** in a key per product, and on reconnect, read the keys the subscriber cares about. The pub/sub message is then a hint, not the source.
2. **Use Redis Streams** with consumer groups, so messages persist and a reconnecting consumer resumes from its last acknowledged ID. The [Redis Streams documentation](https://redis.io/docs/latest/develop/data-types/streams/) describes the model.
3. **Version numbers** on each update, so a subscriber detects a gap and requests the current state.

Use option 1 for state that is always current, option 2 when every event matters, and option 3 as the gap detector for either.

## Recommended architecture

- Product price as a key with a version field.
- Updates write the key and publish a notification with the version.
- Gateways track the last version per product and refetch on a gap.

## Execution flow

1. The gateway reconnects after a drop; it reads the current price keys for products it serves.
2. Live notifications arrive with versions; any version above the expected next value triggers a fetch.
3. The gateway's view converges to the current state within seconds of reconnecting.

## Trade-offs

- Reading state on reconnect adds load for a large catalogue; read only the keys in use by the gateway's clients.
- Streams need trimming and consumer management.

## Edge cases

- **Updates in quick succession** to the same product: the latest version wins.
- **Keys deleted** for discontinued products must be represented, not silently absent.

## Failure recovery

- If a gateway cannot reach Redis, it serves its last known prices with a staleness flag rather than serving nothing.

## Testing strategy

- Publish updates while a subscriber is disconnected; assert it converges to the latest prices after reconnecting.
- Introduce a version gap; assert the subscriber refetches.

## Interview cross-questions

1. Why is pub/sub unsuitable on its own for state? (Answer: it does not store messages, so disconnected subscribers miss them.)
2. What does a version number give a subscriber? (Answer: a way to detect that it missed something.)
3. When are Streams better? (Answer: when each event matters and must be replayed, not just the latest state.)
