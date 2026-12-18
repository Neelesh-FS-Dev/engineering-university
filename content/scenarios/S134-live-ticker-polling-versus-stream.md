---
id: S134
title: "A stock price page polls the server every second and the load grows with every open tab"
difficulty: intermediate
module: realtime
scale_assumptions: "Hypothetical: 200,000 users with the price page open; each polls every second; prices change for 500 instruments and most users watch fewer than five. Numbers are for this exercise."
status: drafted
---

## Problem

The price page polls every second per open tab. Most responses are unchanged, the server does 200,000 requests per second for data that changes a few times a minute per instrument, and battery use on phones is high.

## Constraints

- Prices must appear within about a second of changing.
- Each user should receive only the instruments they watch.
- The design must work through corporate proxies.

## Naive approach

Poll more often for fresher prices.

## Why it fails

Polling sends requests whether or not anything changed. Faster polling multiplies waste and still shows data up to one interval late.

## Possible solutions

1. **Server-sent events** for one-way updates from server to browser, over plain HTTP, with subscriptions per watched instrument.
2. **WebSockets** when the client also sends subscription changes frequently ([Lesson L015](/learn/realtime/websockets-and-realtime-systems)).
3. **Conditional polling** with `ETag` or `If-None-Match` as a fallback for clients that cannot stream, so unchanged responses are small.

Use option 1 for this product, option 2 if the client needs many messages upstream, and option 3 for legacy clients.

## Recommended architecture

- A price service publishes changes per instrument to a fan-out layer.
- Each connection subscribes to its watched instruments only.
- Reconnect with the last sequence to fill gaps, as in [Scenario S035](/scenarios/S035).

## Execution flow

1. The page opens one stream and subscribes to the instruments on screen.
2. A price changes; only connections watching it receive the update.
3. The page reconnects after a drop and resumes from its last sequence number.

## Trade-offs

- Long-lived connections use server resources; plan for concurrent connections, not requests per second.
- Some proxies buffer streams; test with the corporate networks the product serves.

## Edge cases

- **Many instruments per user** make the subscription message large; cap the list.
- **Market closed** sends no updates; the page must show the last price with a time.

## Failure recovery

- If streaming fails, the page falls back to conditional polling at a lower rate and shows a status.

## Testing strategy

- Load test with 50,000 open streams; assert the server handles them within its connection budget.
- Assert a user watching one instrument receives no updates for others.

## Interview cross-questions

1. Why is polling wasteful here? (Answer: most requests return nothing new, so the server and network do work for no change.)
2. Why choose server-sent events over WebSockets for this? (Answer: the data flow is one way, and SSE is simpler over HTTP.)
3. What must a reconnect recover? (Answer: updates missed during the gap, through a sequence or a snapshot.)
