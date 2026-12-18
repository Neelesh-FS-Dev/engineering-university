---
id: S114
title: "Cached dashboards show one tenant's settings to another because the cache key omitted the tenant"
difficulty: intermediate
module: redis-caching
scale_assumptions: "Hypothetical: a dashboard cache keyed by report name and date range; 1,200 tenants share the cache; a tenant-specific theme and currency are part of the response. Numbers are for this exercise."
status: drafted
---

## Problem

Tenant A sees tenant B's currency symbol and report name in the dashboard. The cached response is shared across tenants because the key lacks the tenant identifier.

## Constraints

- Cached responses must never cross tenants.
- Caching must still reduce load for each tenant.
- The fix must apply to every cached response, not only this one.

## Naive approach

Add the tenant ID to this one key.

## Why it fails

Other keys may have the same omission. A single fix leaves the pattern in place, and the next developer may repeat the mistake.

## Possible solutions

1. **Tenant prefix enforced by the cache client.** A wrapper adds the tenant ID to every key from the request's identity, and raw keys are not allowed.
2. **Tests that guard the wrapper**, including a test that fails when a key is built without the tenant.
3. **Do not cache tenant-specific responses** unless the key is built by the wrapper, with the cache holding only tenant-independent data.

Use option 1 with option 2 as the main approach. Option 3 is the fallback for sensitive responses.

## Recommended architecture

- Cache client constructed per request with the tenant from the session.
- Key format `tenant:{id}:{namespace}:{hash}`.
- A lint rule that flags direct cache calls outside the wrapper.

## Execution flow

1. A dashboard request resolves the tenant from the session.
2. The wrapper builds the key with the tenant ID; the cached response belongs to that tenant only.
3. Other tenants have different keys and cannot read it.

## Trade-offs

- Per-tenant keys reduce sharing; caches for common data can stay global if they hold no tenant data.
- The wrapper must be used everywhere; enforcing that takes a review habit and a lint rule.

## Edge cases

- **Shared data** such as public product data should stay shared by design, under a clear namespace.
- **Invalidation** must use the same prefix ([Scenario S024](/scenarios/S024)).

## Failure recovery

- If a leak is found, flush the affected namespace and review other responses for the same omission.

## Testing strategy

- Two tenants request the same dashboard; assert each receives its own settings with the cache warm.
- Assert a key built without the wrapper fails the lint check.

## Interview cross-questions

1. Why is a key without the tenant dangerous? (Answer: the cache returns the same value to anyone who asks with the same key.)
2. What does a wrapper enforce? (Answer: that every key carries the tenant identity, so developers cannot forget it.)
3. When is global caching correct? (Answer: when the data contains nothing specific to a tenant or user.)
