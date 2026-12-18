---
id: S050
title: "A live visitor counter shows numbers that jump up and down"
difficulty: intermediate
module: realtime
scale_assumptions: "Hypothetical: 80,000 concurrent visitors across the site; the counter is pushed to every page every five seconds; clients count sockets they can see; disconnects are common on mobile. Numbers are for this exercise."
status: drafted
---

## Problem

The visitor counter moves by thousands between updates. Users see it drop when they switch apps and rise again when they return. The number is shown as a live fact, so the jumps look like a bug.

## Constraints

- The displayed number should be stable and plausibly accurate.
- Counting must not require a database write per visitor per update.
- Users who disconnect and reconnect must not be counted twice.

## Naive approach

Each gateway reports its socket count, and the counter is the sum of the latest reports.

## Why it fails

Reports arrive at different times, and a gateway that restarts reports zero until it reconnects. Mobile clients disconnect and reconnect often, so the raw count swings with network behaviour, not real visits.

## Possible solutions

1. **Approximate counting with a sliding window.** Count visitors seen in the last 60 seconds, using a set per window keyed by a session ID, and report that.
2. **HyperLogLog** for an approximate distinct count per interval, which needs fixed memory.
3. **Smooth the display.** Show a rounded number, and change it only when the new value differs by more than a set amount.

Use option 1 for the count and option 3 for the display. Option 2 is worth it when the number is very large and memory matters.

## Recommended architecture

- Gateways send heartbeats with session IDs to a counter service, not raw socket counts.
- The counter service keeps recent session IDs per minute in Redis and reports distinct counts.
- The client displays a rounded value that updates at most every 15 seconds.

## Execution flow

1. A reconnecting client sends its session ID again; it is counted once in the window.
2. A gateway restart does not reduce the count, because the counter does not depend on socket totals.
3. The display changes only for meaningful differences.

## Trade-offs

- Approximate counts are stated as approximate; say so in the UI or the documentation.
- A sliding window lags behind real changes by up to a minute.

## Edge cases

- **Bots** inflate the count; filtering is a separate problem and should be stated.
- **Session IDs reused** across browser tabs: count per session, which is the intended behaviour.

## Failure recovery

- If the counter service is down, the page hides the counter rather than showing a frozen or wrong number.

## Testing strategy

- Simulate reconnect storms; assert the reported count changes by less than a set percentage.
- Restart a gateway; assert the count does not drop.

## Interview cross-questions

1. Why are socket counts a poor measure of visitors? (Answer: they measure connections, which churn, not people.)
2. What is HyperLogLog used for? (Answer: estimating distinct counts in fixed memory, with a small error.)
3. Why round the displayed value? (Answer: small changes are noise, and a steady number is easier to trust.)
