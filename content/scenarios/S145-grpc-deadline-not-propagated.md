---
id: S145
title: "Requests keep running in downstream services for minutes after the client has given up"
difficulty: advanced
module: api-backend-architecture
scale_assumptions: "Hypothetical: a gRPC call chain of four services; the edge sets a two-second deadline; the middle service calls downstream without passing the deadline; downstream calls take up to 90 seconds under load. Numbers are for this exercise."
status: drafted
---

## Problem

Clients time out after two seconds, but the work continues in downstream services. Their queues fill with requests nobody is waiting for, and useful requests slow down.

## Constraints

- Each service must stop work when the caller no longer wants it.
- Deadlines must shrink as they pass through the chain.
- The fix must not require every caller to change at once.

## Naive approach

Set a long timeout on each downstream call.

## Why it fails

Each hop gets its own budget, so the chain can take far longer than the client's limit. Timeouts that do not carry the remaining budget waste work at every level.

## Possible solutions

1. **Propagate the deadline** in the request context, so each downstream call uses the remaining time. gRPC carries deadlines in metadata and the client library applies them, as the [gRPC deadlines guide](https://grpc.io/docs/guides/deadlines/) describes.
2. **Check the deadline before expensive work**, returning early when the budget is already spent.
3. **Cancel downstream calls** when the upstream request is cancelled, so cancellation flows through the chain.

Use all three. Propagation sets the budget, the early check avoids starting doomed work, and cancellation stops work in progress.

## Recommended architecture

- Edge sets the deadline; every service passes the context to its outgoing calls.
- Handlers check remaining time before database or external calls.
- Metrics for requests whose deadline expired before completion.

## Execution flow

1. The edge gives the request two seconds.
2. The middle service sees 1.6 seconds left and passes that deadline downstream.
3. Downstream checks the budget before its expensive call; the client's cancellation propagates.

## Trade-offs

- Propagating context needs discipline in every handler; a missed call breaks the chain.
- Early checks add a small amount of code in every handler.

## Edge cases

- **Background work** started by a request should not inherit a short deadline unless it must.
- **Retries** must respect the remaining deadline ([Scenario S038](/scenarios/S038)).

## Failure recovery

- A service that receives no deadline applies a default and logs the missing header, so the gap is visible.

## Testing strategy

- Call the chain with a short deadline; assert downstream services see a reduced deadline and stop early.
- Cancel the client request; assert downstream work is cancelled.

## Interview cross-questions

1. Why don't independent timeouts work? (Answer: each one can be longer than the caller's remaining budget, so the total exceeds what the caller will wait for.)
2. What does an early deadline check save? (Answer: work that cannot be used by anyone.)
3. What does cancellation do? (Answer: it stops work in progress when the caller has gone.)
