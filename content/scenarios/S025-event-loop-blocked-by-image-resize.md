---
id: S025
title: "A Node API stops answering health checks while it resizes uploaded photos"
difficulty: intermediate
module: js-ts-internals
scale_assumptions: "Hypothetical: a Node service with a single process per CPU core; each photo resize takes 400 ms of CPU; uploads arrive at 20 per second; health checks time out after one second. Numbers are for this exercise."
status: drafted
---

## Problem

During upload spikes, the load balancer marks the service unhealthy and removes it, so the remaining instances get more load and the same thing happens to them. The resize code is synchronous CPU work on the main thread.

## Constraints

- Health checks and other requests must keep answering while uploads are processed.
- Uploads must still complete promptly.
- CPU-heavy work must not be lost when the process restarts.

## Naive approach

Call the synchronous image library inside the request handler.

## Why it fails

Node runs JavaScript on one thread with an event loop. A synchronous 400 ms call blocks every other callback for that time, as [Lesson L002](/learn/js-ts-internals/event-loop-and-async-execution) explains. With several uploads in flight, the loop is almost never free.

## Possible solutions

1. **Worker threads** for CPU work. Run the resize in a `worker_threads` pool with a fixed size, so the main thread only hands off jobs and receives results.
2. **Separate worker service** that consumes resize jobs from a queue, with its own scaling. Adds a queue but isolates failures.
3. **Offload to a native service** that runs resize in another process.

Use option 1 for a modest load and option 2 when resize volume grows. Each pool size should match the cores available.

## Recommended architecture

- Upload handler stores the file and enqueues a job; it returns 202 with a status URL.
- A worker pool with four threads (matching the container's CPU limit) performs the resize.
- Health checks run on the main thread and stay responsive.

## Execution flow

1. Upload arrives, is stored, and a job is queued.
2. A pool thread picks the job, resizes, and returns the result.
3. The main thread records the result and updates the status endpoint.

## Trade-offs

- A thread pool adds memory per thread and a messaging layer.
- Returning 202 adds a status step for clients.

## Edge cases

- **Pool saturated.** The queue grows; set a maximum queue length and return 503 with `Retry-After` when full.
- **Worker crash.** The pool replaces the thread; the job is retried a bounded number of times.

## Failure recovery

- Jobs persist in the queue, so a restart does not lose uploads.

## Testing strategy

- Measure event-loop delay (`perf_hooks.monitorEventLoopDelay`) under 20 concurrent uploads, before and after the change.
- Assert the health endpoint answers within 100 ms during the load test.

## Interview cross-questions

1. Why does a synchronous call block health checks? (Answer: the single thread runs one callback at a time; nothing else runs until it returns.)
2. Why not just add more Node processes? (Answer: they help, but each still blocks its own loop; the isolation is per thread or per process anyway, and the pool bounds CPU use.)
3. How do you size the pool? (Answer: near the number of cores available to the container, measured under load.)
