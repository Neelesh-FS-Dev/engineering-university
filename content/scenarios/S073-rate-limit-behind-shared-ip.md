---
id: S073
title: "A per-IP rate limit blocks a whole office because they share one public address"
difficulty: intermediate
module: api-backend-architecture
scale_assumptions: "Hypothetical: an API with a per-IP limit of 100 requests per minute; a customer office of 300 staff shares one NAT address; several staff get 429 at the same time. Numbers are for this exercise."
status: drafted
---

## Problem

A large customer reports intermittent 429 errors. Their whole office shares one outbound IP address through NAT, so the per-IP limit counts their combined traffic as one client.

## Constraints

- Abuse from a single source must still be limited.
- Legitimate shared addresses must not be penalised for others' traffic.
- The limit must not be bypassed by rotating addresses easily.

## Naive approach

Raise the per-IP limit for everyone.

## Why it fails

A higher limit weakens protection against abuse for every client, and it still penalises the office at a larger scale.

## Possible solutions

1. **Limit by authenticated identity** (API key or user) for all authenticated routes, with the per-IP limit only for unauthenticated routes.
2. **Layer the limits**: a generous per-IP ceiling to stop floods, and the tight per-key limit for normal control.
3. **Allow-list known customer addresses** for an explicit, reviewed exception, with its own limit.

Use option 1 as the main control, option 2 for unauthenticated routes, and option 3 only when the customer provides fixed addresses and asks for it.

## Recommended architecture

- Token bucket per API key, shared across instances ([Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting)).
- Edge limit per address for login and signup, where no key exists.
- Responses carry remaining quota headers, so clients can pace themselves.

## Execution flow

1. Each staff member's application uses the customer's API key; the key's bucket limits the total for the customer.
2. The customer's quota is shared by design; the limit reflects their contract.
3. Unauthenticated login attempts from the same address are still limited by the edge rule.

## Trade-offs

- A limit per key is only as good as key management; leaked keys can be used at the key's full quota.
- Edge limits can still hit shared addresses on login pages; keep them generous and show a clear message.

## Edge cases

- **Forwarded headers** from a proxy the customer uses must be trusted only from known addresses ([Project P08](/projects/P08)).
- **Keys shared across many machines** need the quota sized for the whole fleet.

## Failure recovery

- If a customer reports 429s, the support tool shows their key's usage and quota by minute.

## Testing strategy

- Simulate 300 clients behind one address with distinct keys; assert none is limited below its quota.
- Simulate one key exceeding its quota; assert only that key receives 429.

## Interview cross-questions

1. Why is an IP a poor identity? (Answer: many people can share one address, and one person can use many.)
2. Why layer limits? (Answer: a flood needs a cheap ceiling before the expensive per-key checks run.)
3. What should a 429 tell the client? (Answer: when to retry, through Retry-After, and the quota state.)
