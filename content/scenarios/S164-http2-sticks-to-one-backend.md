---
id: S164
title: "After scaling out from two to six backends, one backend still takes half the traffic"
difficulty: intermediate
module: networking-browser
scale_assumptions: "Hypothetical: clients use HTTP/2 through a load balancer that balances connections, not requests; a few hundred long-lived client connections were opened before the scale-out; new backends receive only new connections. Numbers are for this exercise."
status: drafted
---

## Problem

The team added four backends, but two of the original backends still carry most of the load. Clients keep their existing HTTP/2 connections, and each connection sends all its requests to one backend.

## Constraints

- Load must spread across all healthy backends.
- Connection reuse should stay for performance.
- The fix must work for existing clients.

## Naive approach

Restart the old backends.

## Why it fails

Restarting disrupts users and only helps for the duration of the restart. Clients reconnect to whichever backend the balancer chooses, so the imbalance can return.

## Possible solutions

1. **Balance requests, not connections**, by using a proxy that routes individual requests across backends, for HTTP/2 traffic.
2. **Limit connection lifetime** at the proxy or server, so connections are recycled regularly and rebalance naturally.
3. **Send a graceful GOAWAY** from the old backends during a planned rebalance so clients reconnect, which the HTTP/2 specification supports.

Use option 1 where the proxy supports it. Option 2 is the general mechanism. Option 3 is useful during planned changes.

## Recommended architecture

- Edge proxy that balances HTTP/2 requests across backends.
- Maximum connection age set so no connection lives indefinitely.
- Per-backend request metrics, to confirm the balance.

## Execution flow

1. A new backend joins; the proxy routes new requests to it.
2. Old connections reach their maximum age and close; clients reconnect and spread across all backends.
3. The per-backend request rate converges within the connection lifetime.

## Trade-offs

- Shorter connection lifetimes add handshake cost.
- Request-level balancing can break features that rely on per-connection state; check them.

## Edge cases

- **Long streams** can keep a connection busy beyond its age; set a drain time.
- **Health checks** must mark new backends ready before routing to them.

## Failure recovery

- If one backend runs hot, the per-backend metrics show it before users see errors.

## Testing strategy

- After a scale-out in staging, assert the request share per backend is within a tolerance of even within the connection lifetime.
- Assert the proxy sends GOAWAY or closes old connections at the configured age.

## Interview cross-questions

1. Why does HTTP/2 stick to one backend? (Answer: it multiplexes many requests over one connection, so the balancer placed the whole connection on one backend.)
2. What does balancing requests change? (Answer: each request can go to a different backend, spreading load more evenly.)
3. Why limit connection age? (Answer: old connections keep old placement, so recycling them rebalances the load.)
