---
id: S199
title: "The dashboard shows 180 ms average latency and everyone is happy, while one in twenty checkouts takes over four seconds"
difficulty: beginner
module: cicd-observability
scale_assumptions: "Hypothetical: checkout requests at 300 per minute; 95 percent complete in under 200 ms, and 5 percent take 3 to 5 seconds because of a slow payment-provider path; the dashboard shows only the mean. Numbers are for this exercise."
status: drafted
---

## Problem

The mean latency looks healthy, so the dashboard stays green. The slow tail hits one checkout in twenty, which is many customers each hour. Complaints rise, and nothing on the dashboard explains them.

## Constraints

- Latency targets must describe what users experience.
- Dashboards must remain readable.
- The tail must be attributable to a cause.

## Naive approach

Lower the average target.

## Why it fails

The average is the wrong measure of experience. A target on the mean can be met while a large share of users wait far longer.

## Possible solutions

1. **Show percentiles** (p50, p95, p99) alongside the mean, and set targets on a high percentile such as p95 or p99.
2. **Break latency down by path** so the slow payment route is visible on its own.
3. **Trace slow requests** to find which dependency takes the time, so the slow step is named rather than guessed ([Lesson L017](/learn/system-design/high-level-design-and-capacity) covers tracing).
4. **Alert on the tail**, with the percentile and the path in the alert.

Use all four. Percentiles make the problem visible, path breakdown and traces point to the cause, and alerts make it someone's job.

## Recommended architecture

- Latency histograms per route, with p50, p95 and p99 panels.
- Alerts on p95 for the checkout path.
- Sampled traces for requests above the p95 threshold.

## Execution flow

1. The checkout p95 panel rises above its target; the alert fires.
2. The path breakdown shows the payment-provider call as the source.
3. A trace for a slow request confirms the provider's response time.

## Trade-offs

- Percentile metrics need histograms, which cost more storage than averages.
- Tail targets can be harder to meet; agree on them with the product owner.

## Edge cases

- **Low traffic** makes p99 noisy; use a minimum sample count.
- **Averages across routes** hide different behaviour; keep them separate.

## Failure recovery

- A tail problem with a known cause (such as a provider) gets an incident process and a provider escalation.

## Testing strategy

- Inject a slow path at 5 percent of requests in a test environment; assert the p95 alert fires and the average stays below its target.
- Assert the dashboard panels show p50, p95 and p99 for the checkout route.

## Interview cross-questions

1. Why is the mean misleading for latency? (Answer: a few very slow requests can be hidden by many fast ones.)
2. What does p99 mean? (Answer: 99 percent of requests complete at or below that time.)
3. What do traces add? (Answer: the breakdown of one slow request across the services and calls it used.)
