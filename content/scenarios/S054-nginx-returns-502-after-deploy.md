---
id: S054
title: "nginx returns 502 for a minute after every deploy"
difficulty: intermediate
module: linux-git-nginx
scale_assumptions: "Hypothetical: nginx reverse proxies to four application instances; a deploy restarts each instance; the application takes 15 seconds to start listening; traffic is 800 requests per second. Numbers are for this exercise."
status: drafted
---

## Problem

Every deploy produces a short burst of 502 Bad Gateway responses. The application's logs show a clean start, but nginx tries the instance while it is still booting or after it has stopped.

## Constraints

- No user-visible errors during a deploy.
- Deploys must still replace every instance.

## Naive approach

Add a `sleep 30` to the deploy script before switching traffic.

## Why it fails

The sleep is a guess. A slow start takes longer, a fast one wastes time, and nginx still sends requests to an instance that stops during the restart.

## Possible solutions

1. **Readiness gate.** Start the new instance, wait until its health endpoint returns success, then add it to the upstream. Remove the old one only after the new one is serving.
2. **Graceful stop** on the old instance: stop accepting new connections, finish in-flight requests, then exit. Set a `proxy_next_upstream` policy so a failed attempt goes to another instance.
3. **Upstream retries** for idempotent requests, with `proxy_next_upstream error timeout http_502`.

Use options 1 and 2 together. Option 3 is a safety net and must not retry non-idempotent requests.

## Recommended architecture

```nginx
upstream app {
    server 10.0.0.11:3000 max_fails=2 fail_timeout=10s;
    server 10.0.0.12:3000 max_fails=2 fail_timeout=10s;
}
server {
    location / {
        proxy_pass http://app;
        proxy_next_upstream error timeout;
    }
}
```

`max_fails` takes a failing server out of rotation for `fail_timeout`, so a dead instance stops receiving requests quickly.

## Execution flow

1. The deploy starts instance A on a new version; its health check passes after 15 seconds.
2. Instance A joins the upstream; instance B is drained and stopped.
3. Requests that reach B during its shutdown are retried on A.

## Trade-offs

- `proxy_next_upstream` retries add load to healthy instances during incidents.
- Graceful drain needs the application to honour a stop signal.

## Edge cases

- **Long-running requests** delay the drain; set a maximum drain time.
- **Config reload** with `nginx -t` first; a bad config must not be reloaded.

## Failure recovery

- If all instances fail health checks, nginx returns 502; alert on upstream failures before users report it.

## Testing strategy

- Run a load test during a rolling deploy in staging; assert zero 502 responses.
- Kill one instance during load; assert requests succeed through retries for idempotent methods.

## Interview cross-questions

1. Why is a fixed sleep a poor readiness check? (Answer: startup time varies, so the sleep is too long or too short.)
2. What does `max_fails` do? (Answer: it marks a server unavailable for a period after repeated failures.)
3. Why not retry POST by default? (Answer: a retry after a timeout can repeat its effect.)
