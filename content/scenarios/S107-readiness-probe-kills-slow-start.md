---
id: S107
title: "Pods are killed during startup because the liveness probe fires before the cache has loaded"
difficulty: intermediate
module: containers-kubernetes
scale_assumptions: "Hypothetical: a service warms a 2 GB in-memory cache at startup that takes 90 seconds; the liveness probe fails after three checks at 10-second intervals, so pods are restarted at about 30 seconds. Numbers are for this exercise. Kubernetes was not run in this repository; probe behaviour is described from the Kubernetes documentation."
status: drafted
---

## Problem

Each new pod is restarted after about 30 seconds, before its cache is ready. It restarts into the same delay and never becomes healthy. Scaling events fail.

## Constraints

- Pods must not receive traffic before they are ready.
- Pods that are truly stuck must still be restarted.
- The startup allowance must be bounded.

## Naive approach

Lower the cache size so it loads faster.

## Why it fails

It shrinks the cache and reduces the hit rate, and any future growth reintroduces the problem.

## Possible solutions

1. **Startup probe** that allows a longer period for initial startup. Liveness checks wait until the startup probe succeeds, as the [Kubernetes probes documentation](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/) describes.
2. **Readiness probe** that stays failing until the cache is warm, so traffic is not routed to a pod that is not ready.
3. **Liveness probe that checks only that the process responds**, not the cache, so a slow but healthy pod is not restarted.

Use all three. The startup probe bounds the warm-up, readiness controls traffic, and a simple liveness check avoids restarting working pods.

## Recommended architecture

- Startup probe with a failure threshold that covers the worst observed warm-up time, plus margin.
- Readiness endpoint returns success only after the cache flag is set.
- Liveness endpoint checks the event loop or main thread, not dependencies.

## Execution flow

1. A new pod starts; the startup probe allows up to five minutes.
2. The cache loads; readiness becomes true; the pod joins the service.
3. Liveness checks run from then on, and a hung process is restarted.

## Trade-offs

- A long startup allowance slows detection of a pod that never starts; the bound should be measured, not guessed.
- Readiness that depends on a cache can flap if the cache is cleared; define what happens then.

## Edge cases

- **Warm-up that fails** must still end: the startup probe's bound ends it.
- **Dependencies** down for a long time should make readiness false, but should not cause liveness restarts.

## Failure recovery

- If warm-up time grows, the startup allowance is raised after measuring the new time, and the cache size is reviewed.

## Testing strategy

- Start a pod with a slow warm-up in staging; assert it is not restarted and becomes ready.
- Hang the main thread; assert liveness restarts it.

## Interview cross-questions

1. Why separate startup from liveness? (Answer: a liveness check during a legitimately slow start restarts a pod that would have become healthy.)
2. What does readiness control? (Answer: whether the pod receives traffic from its service.)
3. Why not check dependencies in liveness? (Answer: a dependency outage would restart every pod and make the outage worse.)
