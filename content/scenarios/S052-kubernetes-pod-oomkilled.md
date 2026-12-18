---
id: S052
title: "Pods restart every few hours with OOMKilled after a memory limit was lowered"
difficulty: intermediate
module: containers-kubernetes
scale_assumptions: "Hypothetical: a service with a 512 MiB memory limit, a steady working set of 300 MiB, and a cache that grows until it is trimmed; restarts happen about every four hours per pod. Numbers are for this exercise. Not run on a cluster; the behaviour is described from the Kubernetes documentation."
status: drafted
---

## Problem

Pods restart with the reason `OOMKilled`. The restart count rises slowly. The memory limit was lowered last week to save cost.

## Constraints

- Restarts must stop without raising the bill much.
- The service must keep its cache hit rate.

## Naive approach

Restart the deployment on a schedule.

## Why it fails

A scheduled restart hides a leak or an unbounded cache and does not fix the cause. Each restart also drops the warm cache, which raises database load.

## Possible solutions

1. **Measure before changing limits.** Read the memory working set over time from metrics and find whether it grows (a leak or an unbounded cache) or is steady and peaks at deploy or traffic bursts.
2. **Bound the cache** with a maximum size and an eviction policy, sized below the limit with headroom.
3. **Raise the limit** only to a value that covers the measured peak plus a margin.

Use option 1 first, then 2. Option 3 is valid only after the working set is understood. The [Kubernetes documentation on resource management](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/) explains requests and limits.

## Recommended architecture

- Memory request and limit set from measured percentiles, not guesses.
- In-process cache with a size bound, or moved to Redis with its own memory policy ([Scenario S023](/scenarios/S023)).
- Alerts on working set approaching the limit, before the kill.

## Execution flow

1. Metrics show the working set rising to the limit over four hours, then the kill.
2. The cache is bounded at 200 MiB; the working set plateaus below 400 MiB.
3. The limit is set to 512 MiB, with the request at 400 MiB.

## Trade-offs

- A bounded cache lowers the hit rate; measure it before and after.
- Higher requests reduce how many pods fit on a node.

## Edge cases

- **Garbage-collected runtimes** keep memory above the live set until collection; the limit must cover that gap.
- **Memory from native libraries** may not appear in the language runtime's own numbers; use the container metric.

## Failure recovery

- The restart reason and the last state are visible with `kubectl describe pod`; keep the event history as evidence.

## Testing strategy

- Run a soak test for the expected duration and assert the working set plateaus.
- Assert the cache never exceeds its configured size under a synthetic key flood.

## Interview cross-questions

1. What does OOMKilled mean? (Answer: the container exceeded its memory limit and the kernel killed its process.)
2. Why are requests and limits different? (Answer: the request is what the scheduler reserves; the limit is the ceiling.)
3. Why is a scheduled restart a poor fix? (Answer: it hides the growth and drops the warm cache on every restart.)
