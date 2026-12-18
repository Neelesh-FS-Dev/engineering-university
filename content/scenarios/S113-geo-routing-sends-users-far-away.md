---
id: S113
title: "Users in Singapore are routed to a data centre in Virginia because DNS geo-routing uses the resolver's location"
difficulty: intermediate
module: networking-browser
scale_assumptions: "Hypothetical: three regions; DNS geo-routing picks a region from the resolver's address; some users use a public resolver whose location is far from them; latency to the wrong region is 230 ms against 20 ms. Numbers are for this exercise."
status: drafted
---

## Problem

Users of a popular public DNS resolver are sent to a region far from them. Their page loads are slow, and the team sees poor latency for an entire country.

## Constraints

- Users must reach the nearest healthy region.
- Failover must still work when a region is down.
- The DNS answer must stay cacheable.

## Naive approach

Route every user to the region nearest to the company's headquarters.

## Why it fails

It fixes one group and makes others worse. It ignores where users are.

## Possible solutions

1. **EDNS client subnet** where the resolver forwards part of the client's address, so geo-routing can use the user's network rather than the resolver's. Support depends on the resolver and the DNS provider; check both.
2. **Anycast** for the front door, where the same address is announced from many locations and routing picks the nearest.
3. **Latency-based routing** through a global load balancer that measures and chooses regions.

Use option 3 or 2 for the front door, and option 1 where the DNS provider supports it. Each option has to be verified against real traffic, not assumed.

## Recommended architecture

- Global load balancer with health checks per region.
- Regional stacks that can serve the full product for their users.
- Measurement from real-user monitoring by country and resolver type.

## Execution flow

1. A user in Singapore resolves the name; the routing chooses the region with the lowest measured latency for that network.
2. If that region fails its health checks, traffic moves to the next nearest.
3. Real-user latency by country is compared before and after.

## Trade-offs

- Regional stacks multiply operational work and data residency questions.
- Routing decisions can change with measurements, making behaviour harder to predict.

## Edge cases

- **Data that must stay in a region** cannot follow the latency rule; route by residency first.
- **DNS caching** keeps old answers for the TTL; keep TTLs short enough for failover.

## Failure recovery

- A region outage moves traffic within the health-check interval plus the TTL.

## Testing strategy

- Query the name from probes in several countries and assert the chosen regions.
- A game day that disables a region and measures the time to failover.

## Interview cross-questions

1. Why does the resolver's location matter? (Answer: DNS geo-routing often sees the resolver, not the user.)
2. What is anycast? (Answer: one address announced from many places, so the network routes each user to a nearby one.)
3. Why keep TTLs short? (Answer: failover waits for cached answers to expire.)
