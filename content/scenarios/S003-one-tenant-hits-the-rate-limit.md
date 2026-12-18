---
id: S003
title: "One customer's integration retries in a loop and starves everyone else"
difficulty: intermediate
module: api-backend-architecture
scale_assumptions: "Hypothetical: 300 tenants share one API cluster; normal traffic is 2,000 requests per second in total; one tenant's broken integration sends 1,500 requests per second for 20 minutes. Numbers are for this exercise."
status: drafted
---

## Problem

A single tenant's integration enters a retry loop after a bad deploy on their side. Its traffic pushes the shared cluster to its limits, and latency rises for every other tenant. The on-call engineer asks: why did one customer affect all the others, and how do we prevent it?

## Constraints

- Other tenants must keep their normal latency while the noisy tenant is limited.
- The noisy tenant should receive clear, actionable errors, not silence.
- Limits must be enforced before the expensive work starts.
- Limits must hold across all API instances, not just one.

## Naive approach

Each instance keeps an in-memory counter of requests per API key and rejects requests above a fixed number per minute.

## Why it fails

- Limits are per instance. With 20 instances, a tenant gets up to 20 times the intended limit.
- A fixed window lets double the limit through at the window boundary.
- The limiter does not protect the database if the expensive work is still done before the limit check.

## Possible solutions

1. **Shared token bucket per tenant, in Redis.** Each tenant has a bucket with a burst capacity and a refill rate. Check and decrement in one atomic script, so all instances share the same state. See the limiter in `src/lib/rate-limit.ts`, which is the in-process version of this idea.
2. **Per-tenant concurrency limits.** Cap the number of in-flight requests per tenant, so slow requests cannot hold every worker.
3. **Bulkheads.** Give each tenant tier its own pool of workers or connections, so a noisy tenant can exhaust only its own pool.

Use option 1 for request rate, option 2 to protect workers from slow requests, and option 3 for isolation between plans.

## Recommended architecture

- The gateway checks the tenant's token bucket before routing (see [Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting)).
- Rejected requests get `429` with `Retry-After`, a Problem Details body, and the tenant's remaining quota in headers.
- A per-tenant concurrency limit runs in the application, using the bulkhead idea from [Lesson L027](/learn/microservices-events/distributed-transactions-and-resilience).

## Execution flow

1. The noisy tenant sends 1,500 requests per second. The bucket allows its burst, then refuses the rest with `429`.
2. The integration's retries honour `Retry-After`, which spreads the load.
3. Other tenants' buckets are unaffected, so their latency stays near normal.
4. The on-call engineer sees the tenant in the rate-limit metrics and contacts them with the exact status codes and quota.

## Trade-offs

- Redis-backed limits add a network round trip to every request. Keep the script short and the Redis instance close.
- If Redis is down, decide whether to fail open (no limit, risk of overload) or fail closed (reject everything). Most APIs fail open for reads and closed for expensive writes.
- Generous bursts help legitimate spikes but let a noisy tenant hurt others for the burst duration.

## Edge cases

- **A tenant with many API keys.** Limit by tenant, not only by key, or the limit is multiplied by the number of keys.
- **Retries that ignore `Retry-After`.** Limits do not protect you from clients that retry immediately. Return `429` consistently and track clients that ignore it.
- **Shared IP addresses.** Limits keyed by IP punish unrelated customers behind one NAT. Key by authenticated identity where possible.

## Failure recovery

- Once the noisy tenant fixes its integration, its bucket refills and service resumes without a deploy.
- If the limit was set too low for a legitimate customer, raise it for that tenant only, and record the change with a reason.

## Testing strategy

- Unit test the bucket with a fake clock: burst, refill, and rejection with a correct `retryAfterMs`.
- Load test two tenants on the same cluster: one at 10 times its limit, one normal. Assert the normal tenant's p99 latency stays within its budget.
- Kill one Redis node during the test and assert the configured fail-open or fail-closed behaviour.

## Interview cross-questions

1. Why not rely on the database to protect itself? (Answer: the database is the most expensive resource; the limit must be checked before it is reached.)
2. Why is a token bucket better than a fixed window here? (Answer: it allows short bursts while bounding the sustained rate, and it has no boundary double-count.)
3. How do you explain a 429 to a customer's engineers? (Answer: the status code, the `Retry-After` value, the quota headers and a link to the documented limits.)
