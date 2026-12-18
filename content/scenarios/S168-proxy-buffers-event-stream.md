---
id: S168
title: "Live updates arrive in large bursts through the proxy, even though the server sends each event immediately"
difficulty: intermediate
module: linux-git-nginx
scale_assumptions: "Hypothetical: a server-sent events endpoint behind nginx; nginx buffers proxied responses by default; events are small and frequent. Numbers are for this exercise."
status: drafted
---

## Problem

Users see live updates appear in batches every few seconds instead of as they happen. The application sends each event immediately, but the proxy holds them in its buffer until it fills or the upstream closes.

## Constraints

- Streaming endpoints must flush events promptly.
- Buffering must stay on for normal responses where it helps.
- The fix must be scoped to streaming routes.

## Naive approach

Lower the server's flush interval.

## Why it fails

The server already flushes. The buffer is in the proxy, and the server cannot control what the proxy does with the bytes.

## Possible solutions

1. **Disable buffering for the streaming location** with `proxy_buffering off`, scoped to the route that streams.
2. **Set the response header** the proxy honours, such as `X-Accel-Buffering: no`, from the application for streaming responses.
3. **Keep the upstream connection open** with a sensible read timeout, so long streams are not cut off.

Use options 1 and 2 together for the route. Option 3 keeps the stream from failing when it is quiet.

## Recommended architecture

```nginx
location /events {
    proxy_pass http://app;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 1h;
}
```

The rest of the site keeps its buffering settings.

## Execution flow

1. A client connects to `/events`; nginx forwards the request without buffering.
2. Each event from the application reaches the client as it is written.
3. Idle periods are kept open by the read timeout and heartbeats.

## Trade-offs

- Unbuffered proxying gives slightly more work to nginx per connection.
- Long read timeouts keep dead connections around longer; heartbeats help.

## Edge cases

- **Compression** of event streams can buffer as well; disable it for that route.
- **Other proxies** in front of nginx can buffer too; check each hop.

## Failure recovery

- If events arrive in bursts after a config change, the nginx configuration for that location is the first place to check.

## Testing strategy

- Send events every second through the proxy; assert each arrives within a fraction of a second.
- Assert the non-streaming routes still have buffering enabled.

## Interview cross-questions

1. Why doesn't the server's flush fix it? (Answer: the proxy holds the bytes after the server has sent them.)
2. Why scope the change to one location? (Answer: buffering helps ordinary responses, and turning it off everywhere costs performance.)
3. What does a read timeout do for a stream? (Answer: it closes the connection if nothing arrives for that long, so quiet streams need heartbeats.)
