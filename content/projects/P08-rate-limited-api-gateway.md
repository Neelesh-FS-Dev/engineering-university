---
id: P08
title: "Rate-limited public API gateway"
difficulty: intermediate
modules: [api-backend-architecture, linux-git-nginx, redis-caching]
summary: "Put a public API behind nginx with per-tenant limits shared across instances, honest 429 responses and a config that is tested before every reload."
status: drafted
---

## Problem

A public API serves many tenants. One tenant's bug must not slow the others, limits must hold across several application instances, and every limit response must tell the client what to do.

## Requirements

- Per-tenant token bucket shared across instances ([Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting), [Scenario S003](/scenarios/S003)).
- Coarse per-IP limits at the edge with nginx ([Lesson L018](/learn/linux-git-nginx/linux-git-shell-and-nginx)).
- 429 with `Retry-After` and a Problem Details body.
- Configuration changes are checked with `nginx -t` in CI before reload.

## Architecture

- nginx: TLS, coarse per-address limit with `limit_req`, `gzip_proxied any` for proxied traffic, upstream to the API.
- API: tenant identity from the key, token bucket in Redis updated by one atomic script.
- Metrics: rejections per tenant and per route, exported for alerting.

## Key decisions to record

- Fail open or fail closed when Redis is down, per route.
- Which key defines a tenant when a tenant has many API keys.
- Whether the edge limit trusts forwarding headers, and from which addresses.

## Milestones

1. nginx config with the edge limit; a burst test.
2. Shared bucket in Redis; a test with two API instances.
3. Problem Details responses and `Retry-After`.
4. CI step that runs `nginx -t` on the config.

## Tests to write

- The edge limit returns 429 for a burst (measure the rejection rate at your configured rate and burst).
- Two instances share one tenant's bucket.
- A forwarded header from an untrusted address is ignored.
- A config with a syntax error fails the CI step.

## Definition of done

Load test shows the noisy-tenant scenario contained, the config check runs in CI, and the runbook explains how to raise one tenant's limit.

## Extensions

Usage-based quotas, and a developer portal that shows each tenant its remaining quota.
