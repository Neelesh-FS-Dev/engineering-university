---
id: S170
title: "A Node service fails with 'too many open files' every afternoon because outbound connections are not released"
difficulty: intermediate
module: backend-frameworks
scale_assumptions: "Hypothetical: a service makes outbound HTTP calls for each request; response bodies are not consumed on one error path; the process limit is 1,024 open files; the error appears after about 900 open sockets. Numbers are for this exercise."
status: drafted
---

## Problem

Every afternoon the service begins failing with `EMFILE: too many open files`. Restarting clears it. The growth comes from sockets that stay open because a response body is never read or closed on an error path.

## Constraints

- Sockets must be released on every path.
- Limits must be set deliberately, not raised as a first fix.
- Outbound calls need timeouts so they cannot hang indefinitely.

## Naive approach

Raise the file descriptor limit.

## Why it fails

It delays the failure and the leak continues. The limit becomes the time the leak takes to hit it.

## Possible solutions

1. **Consume or cancel every response body**, including on errors, so the connection returns to the pool. Node's [HTTP agent documentation](https://nodejs.org/api/http.html) describes connection reuse and its limits.
2. **Set agent limits and timeouts** so a leak hits a bound early and requests fail clearly rather than the process failing.
3. **Measure open handles** over time, so growth is visible before it becomes an outage.
4. **Raise the limit** only after the leak is fixed, to match the real peak.

Use options 1 and 3 first, option 2 as a guard, and option 4 when the peak demands it.

## Recommended architecture

- A shared HTTP client with a bounded pool and timeouts.
- A helper that always consumes or destroys responses in a `finally` path.
- A metric for open handles and sockets.

## Execution flow

1. An outbound call fails with an error response; the helper consumes the body and releases the socket.
2. Open sockets stay flat across the afternoon.
3. If a leak reappears, the metric rises first and alerts.

## Trade-offs

- Consuming error bodies costs bandwidth for responses that are not used.
- Pool limits can queue requests when outbound traffic peaks; size them for the peak.

## Edge cases

- **Streams** that are abandoned mid-read must be destroyed, not left open.
- **Retries** must release the previous attempt's socket before starting another.

## Failure recovery

- A restart is the mitigation during an incident; the metric shows whether the fix worked.

## Testing strategy

- Run 10,000 calls that fail with an error status; assert the open handle count returns to its starting value.
- Assert outbound calls time out at the configured limit.

## Interview cross-questions

1. Why does an unread body keep the socket open? (Answer: the connection cannot be reused or closed cleanly until the response is consumed or destroyed.)
2. Why is raising the limit a weak fix? (Answer: the leak continues and eventually reaches the new limit.)
3. What does a pool limit protect? (Answer: the process from exhausting its handles, at the cost of queueing when busy.)
