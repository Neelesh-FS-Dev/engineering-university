---
id: L022
slug: observability-metrics-logs-traces-and-slos
module: cicd-observability
order: 2
day: 24
title: "Observability: metrics, logs, traces and SLO burn-rate alerts"
summary: "How a running service explains itself through metrics, logs and traces, how histogram buckets turn latency into percentiles, why alerts should fire on error-budget burn rate instead of raw errors, and how to unit-test alert rules with promtool. The histogram, label guard, trace context and burn-rate code was tested with Vitest and the alert rules were checked and tested with promtool 3.17.0. No Prometheus server or OpenTelemetry collector was run."
difficulty: intermediate
prerequisites: [L021, L012]
tags: [observability, metrics, logs, traces, slo, error-budget, burn-rate, prometheus, histogram, promtool, opentelemetry]
related: [L021, L027, L028]
status: drafted
quiz:
  - question: "Why are histogram buckets stored as cumulative counts in Prometheus?"
    options:
      - "So that each scrape resets the counts to zero."
      - "So that any quantile can be estimated later by reading the bucket whose cumulative count crosses the target rank."
      - "So that the metric fits in a single byte."
      - "Because Prometheus cannot store floating point numbers."
    answer: 1
    explanation: "A cumulative bucket count is the number of observations less than or equal to its upper bound. The estimate for a quantile comes from finding the bucket where the cumulative count first reaches the rank, then interpolating inside it."
  - question: "A burn rate of 14.4 on a 99.9% SLO over a 1-hour window means what?"
    options:
      - "Latency is 14.4 times the target."
      - "The error budget is being spent 14.4 times faster than the SLO allows, so about 2% of a 30-day budget is gone in that hour."
      - "The service handled 14.4 requests per second."
      - "The alert has fired 14 times."
    answer: 1
    explanation: "The error budget for 99.9% is 0.1%. A burn rate of 14.4 means errors are 14.4 times that rate. Over 30 days, one hour at that rate uses 14.4 / 720, which is 2% of the budget."
  - question: "Why should a high-cardinality label such as user_id not be added to a Prometheus metric?"
    options:
      - "Prometheus does not allow strings in labels."
      - "Each distinct value creates a new time series, so memory and query cost grow with the number of users."
      - "It makes the histogram less accurate."
      - "It breaks the trace id."
    answer: 1
    explanation: "Every unique combination of label values is its own series. Unbounded labels such as user IDs, request IDs or raw URLs can exhaust memory and slow every query. Put those values in logs or traces instead."
interview:
  - question: "What is the difference between metrics, logs and traces, and when would you reach for each?"
    level: intermediate
    answer: "Metrics are numeric aggregates over time, cheap to store and good for dashboards and alerts, such as request rate and p99 latency. Logs are discrete events with rich detail, good for explaining one failure. Traces follow one request across services with timing for each hop, good for finding which dependency made a request slow. I start from a metric alert, then use a trace to find the slow hop and logs to see the error text."
    signal_source: author
    follow_ups:
      - "Why are metrics cheaper to store than logs?"
      - "How would you connect a log line to a trace?"
  - question: "Explain how an SLO-based burn-rate alert works and why it is better than alerting when errors exceed a fixed count."
    level: advanced
    answer: "An SLO sets a target such as 99.9% good requests. The error budget is the allowed 0.1% of failures. A burn rate compares the current error ratio with the budget rate. A fixed count ignores traffic volume and fires on harmless spikes. A burn-rate alert pages only when the budget would be exhausted quickly. Pairing a long window with a short one, such as 1 hour and 5 minutes, makes the alert fire for sustained burns and clear quickly when the burn stops."
    signal_source: author
    follow_ups:
      - "What does the for clause do, and what does it protect against?"
      - "Why would you use two windows instead of one?"
  - question: "Your p99 latency dashboard looks fine but customers report slow checkouts. What do you check?"
    level: senior
    answer: "A percentile over all requests can hide a slow minority, such as one route or one region. I would break the latency histogram down by route and region, check whether the slow requests cluster in a path, then follow sampled traces for those requests to see which downstream call adds the time. I would also check whether the metric is measured at the server or at the client, since queueing before the server is invisible to server-side timing."
    signal_source: author
    follow_ups:
      - "How would you measure time spent waiting in a queue before the handler starts?"
      - "What is the risk of adding a label for every route?"
references:
  - title: "Metric types: histogram and summary"
    source: "Prometheus documentation"
    url: "https://prometheus.io/docs/concepts/metric_types/"
    type: official-docs
    difficulty: beginner
    language: en
    why: "Defines cumulative histogram buckets, the _bucket, _sum and _count series, and how they are used for quantiles."
  - title: "Histograms and summaries: practices"
    source: "Prometheus documentation"
    url: "https://prometheus.io/docs/practices/histograms/"
    type: official-docs
    difficulty: intermediate
    language: en
    why: "Explains how to choose bucket boundaries and why averaging quantiles across instances is wrong."
  - title: "Unit testing for rules"
    source: "Prometheus documentation"
    url: "https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/"
    type: official-docs
    difficulty: intermediate
    language: en
    why: "Documents the promtool test rules format used by the lab's alert test file."
  - title: "Alerting on SLOs"
    source: "Google SRE Workbook"
    url: "https://sre.google/workbook/alerting-on-slos/"
    type: book
    difficulty: intermediate
    language: en
    why: "The source of the multi-window, multi-burn-rate table; the 14.4 burn rate and the 2% budget in one hour come from here."
  - title: "Service Level Objectives"
    source: "Google SRE Book"
    url: "https://sre.google/sre-book/service-level-objectives/"
    type: book
    difficulty: beginner
    language: en
    why: "Defines SLI, SLO and error budget, the vocabulary this lesson relies on."
  - title: "Signals"
    source: "OpenTelemetry documentation"
    url: "https://opentelemetry.io/docs/concepts/signals/"
    type: official-docs
    difficulty: beginner
    language: en
    why: "Defines traces, metrics and logs as the signals a vendor-neutral system emits, which this lesson maps to the lab."
  - title: "Async context tracking"
    source: "Node.js documentation"
    url: "https://nodejs.org/api/async_context.html"
    type: official-docs
    difficulty: intermediate
    language: en
    why: "Documents AsyncLocalStorage, the mechanism the lab uses to carry a trace id across await without passing it as an argument."
---

## What is it

Observability is the ability to answer questions about a running system from the data it emits, without shipping a new build to find out what happened. The data comes in three forms. **Metrics** are numbers aggregated over time, such as request count and latency buckets. **Logs** are discrete events with detail, such as "payment declined: card expired". **Traces** follow one request across services and record how long each step took.

On top of these signals sits a reliability contract. A **service level indicator** (SLI) is a measured ratio, such as the share of requests that succeed in under 300 ms. A **service level objective** (SLO) is the target for that ratio, such as 99.9% over 30 days. The **error budget** is the failure the SLO allows: 0.1% of requests. A **burn rate** says how fast that budget is being used.

## Why does it exist

A service that fails in production with no telemetry can only be debugged by guessing. Before observability, teams read a log file on one server and hoped the failing request was there. Distributed systems make this worse: one checkout touches a cart service, a payment service, a queue and a shipping API, and the failure may be in any of them.

Alerts on raw error counts also fail. A service that handles a million requests a day and one that handles a hundred can both produce 50 errors an hour. Only the ratio against traffic tells you whether users are hurt, and only the ratio against the SLO tells you whether the team must act now.

## Prerequisites

You should be comfortable with [L021, CI/CD, the test pyramid and safe releases](../cicd-observability/cicd-testing-and-release-safety.md), which covers release gates and rollback, and with [L012, API design, errors and rate limiting](../api-backend-architecture/api-design-errors-and-rate-limiting.md), which defines the status codes that the error ratio is computed from. Basic PromQL, the Prometheus query language, helps with the rules file but is explained in the Architecture section.

## How it works internally

**Histograms.** A histogram has a set of upper bounds, such as 0.1, 0.5 and 1 second. Each observation increments every bucket whose bound is at least the value, so the counts are cumulative. The lab's `createHistogram` keeps one counter per bucket and computes cumulative totals when asked. Prometheus stores the same information as `_bucket{le="..."}` series plus `_sum` and `_count`.

**Quantile estimates.** A histogram does not store individual values, so a percentile is an estimate. To estimate the q-quantile, find the rank `q * total`, find the first bucket whose cumulative count reaches that rank, then interpolate linearly inside that bucket. The estimate can be wrong by up to the width of the bucket, which is why bucket choice matters. If the rank falls in the `+Inf` bucket, the best finite answer is the last bound.

**Label cardinality.** Each unique combination of label values is a separate time series. The lab's `createCounterWithGuard` caps the number of series and folds new combinations into one overflow series, which keeps memory bounded when a label accidentally carries user IDs.

**Trace context.** A trace id should reach every log line written during a request, including lines written after an `await`. Passing it through every function signature is error-prone. Node's `AsyncLocalStorage` keeps a store that follows the async call chain, so `runWithTrace` sets the id once and `logLine` reads it wherever it is called.

**Burn rate.** `burnRate(errorRatio, sloTarget)` returns `errorRatio / (1 - sloTarget)`. With a 99.9% target the budget rate is 0.001. An error ratio of 0.0144 gives a burn rate of 14.4. Over a 30-day window, one hour at that rate consumes 14.4 / 720 = 2% of the budget, which is the threshold the SRE Workbook uses for a fast page.

## Step-by-step execution flow

1. A request arrives. The service sets a trace id and runs the handler inside `runWithTrace`.
2. The handler measures its duration and calls `histogram.observe(seconds)`, which increments one bucket and the running sum and count.
3. Any log line written during the request goes through `logLine`, which adds `trace_id` from the async store.
4. Prometheus scrapes `_bucket`, `_sum` and `_count` every scrape interval.
5. A recording rule computes the 5-minute and 1-hour error ratio: errors divided by all requests over each window.
6. The alert expression compares both ratios with `14.4 * 0.001`. It must be true continuously for the `for` duration, which is 2 minutes, before the alert fires.
7. Alertmanager routes the firing alert. A human is paged only for `severity: page`.

## Architecture

```
request ─► handler ─► histogram.observe() ──► /metrics ◄── Prometheus scrape
    │                                                   │
    └─► runWithTrace(id) ─► logLine() ─► JSON log ─► log store
                                                        │
                    recording rules (5m, 1h ratios) ◄───┘
                              │
                 alert: ratio_1h > 14.4 × budget
                         AND ratio_5m > 14.4 × budget   (for: 2m)
                              │
                         Alertmanager ─► on-call
```

The lab implements the in-process parts: histogram, label guard, trace context and burn rate. The scrape, storage and routing parts are outside the repository, and they were not run.

## Real-world analogy

A bank has three ways to tell you about your money. The monthly statement is a metric: totals over a period, cheap to store, useless for explaining one disputed charge. The individual transaction record is a log: detailed and specific. The payment's journey through the intermediary banks is a trace. The fraud team does not wait for the statement to show a problem. It watches the rate of suspicious transactions against normal volume, which is the burn-rate idea.

## Practical example

The lab's files are `src/lib/observability.ts`, `labs/observability/slo-burn.rules.yml` and `labs/observability/slo-burn.test.yml`.

What was run:

| Check | Command | Result |
|---|---|---|
| Unit tests for histogram, label guard, trace context and burn rate | `npx vitest run tests/observability.test.ts` | 10 of 10 passing |
| Rule syntax and semantics | `promtool check rules labs/observability/slo-burn.rules.yml` | SUCCESS, 3 rules found |
| Alert behaviour over simulated time | `promtool test rules labs/observability/slo-burn.test.yml` | SUCCESS |

The alert test feeds 2% errors for 90 minutes. The rule should be pending at 1 minute and firing at 3 minutes, because `for: 2m` counts from the first evaluation where the expression is true. The first version of the test expected no alert at 3 minutes and promtool reported a failure. The rule was right and the expectation was wrong: the condition had been true since the first evaluation, so the alert had been pending for two minutes by then. The test was corrected to check 1 minute (pending, not firing) and 3 minutes (firing). A healthy service at 0.1% errors never fires.

Two things were not run: a Prometheus server scraping the lab, and an OpenTelemetry SDK. The trace context is in-process only and does not cross a network boundary.

## Production-level code

The quantile function interpolates inside the bucket that holds the target rank:

```ts
quantile(q) {
  if (q < 0 || q > 1) throw new RangeError('q must be between 0 and 1');
  if (total === 0) return Number.NaN;
  const rank = q * total;
  const cum = cumulative();
  const i = cum.findIndex((c) => c >= rank);
  if (i === sorted.length) return sorted[sorted.length - 1]!; // in +Inf: the best answer is the last bound
  const lower = i === 0 ? 0 : sorted[i - 1]!;
  const upper = sorted[i]!;
  const before = i === 0 ? 0 : cum[i - 1]!;
  const inBucket = cum[i]! - before;
  return lower + ((rank - before) / inBucket) * (upper - lower);
},
```

The label guard keeps memory bounded when a label accidentally receives unbounded values:

```ts
if (!counts.has(key) && counts.size >= maxSeries) {
  overflowed++;
  counts.set('{"overflow"}', (counts.get('{"overflow"}') ?? 0) + 1);
  return;
}
```

The alert rule requires both windows to agree, so a brief spike does not page and a burn that has already stopped clears quickly:

```yaml
- alert: ErrorBudgetBurnFast
  expr: job:http_errors:ratio_rate1h > (14.4 * 0.001) and job:http_errors:ratio_rate5m > (14.4 * 0.001)
  for: 2m
  labels:
    severity: page
```

## Trade-offs

- **Histograms vs summaries.** Histogram quantiles can be aggregated across instances and computed at query time, but they are approximate and depend on bucket choice. Summaries are exact per instance but cannot be merged.
- **Short vs long windows.** A short window reacts fast and can flap. A long window is stable and reacts late. The two-window rule accepts a little complexity to get both.
- **Detail vs cost.** More labels give better slicing and cost more series. More buckets give better percentiles and cost more series.
- **Logs vs traces for debugging.** Logs are simple to add and expensive at volume. Traces show structure but need sampling, which can drop the one request you care about.

## Performance implications

`observe()` does a linear search over bucket bounds in the lab, which is fine for a dozen buckets. Production clients use similar or faster code. Cost grows with the number of series, not with request volume, so the label guard matters more than micro-optimising the increment. `AsyncLocalStorage` adds a small overhead to async work; measure it on your hot path before assuming it is free.

## Security considerations

Logs often contain data that must not be stored: tokens, card numbers, full addresses. Redact at the logging boundary, not in each call site. Metric labels are visible to anyone who can query Prometheus, so they must not carry personal data. A trace id is an identifier, not a secret, but it should not be sent to third parties without thought, since it links records across services.

## Scalability considerations

Series count is the scaling limit for a metrics store. A service with 20 routes, 5 status classes and 10 buckets has 1,000 histogram series before any other label. Adding a region and a customer tier multiplies that. Recording rules precompute expensive ratios so dashboards and alerts do not rescan raw series on every evaluation. Sampling traces keeps trace storage bounded but makes per-request debugging depend on sampling policy.

## Common mistakes

- Alerting on average latency. Averages hide the slow tail. Use histogram quantiles per route.
- Putting user IDs, request IDs or raw URLs in labels. This is the most common cause of a metrics store running out of memory.
- Choosing bucket bounds that do not include the SLO threshold. If the SLO is 300 ms and no bucket ends at 0.3, the percentile estimate is coarse exactly where you care.
- Using one window for a burn alert. A single short window flaps. A single long window pages late.
- Forgetting the `for` clause. Without it, one bad evaluation pages someone.
- Writing alert rules and never testing them. A rule that is wrong in its window or threshold fails silently. This lesson's first test expectation was wrong in exactly this way.

## Edge cases and failure scenarios

- **No traffic.** A ratio over a window with zero requests is undefined. Alert expressions that divide by zero produce no series, so the alert is silent. A service that stops serving entirely may not page. Add a separate alert for absent or stale metrics.
- **Counter resets.** A restarted process resets its counters. `rate()` handles drops by treating them as resets, but a reset in the middle of a window can distort short ranges.
- **Rank in the +Inf bucket.** The estimate cannot exceed the last finite bound, so a p99 above the top bucket looks capped. Add a bucket above any value you would alert on.
- **Trace id lost at a queue.** `AsyncLocalStorage` follows awaits, not messages. A consumer reading from a queue starts with no trace unless the producer put the id in the message headers.
- **Logs written outside a request.** `logLine` omits `trace_id` when there is no store. Background jobs should start their own trace.

## Debugging and troubleshooting

Start with the alert expression, not the dashboard. Evaluate the two ratio series separately and check the raw numerator and denominator. If the numerator is zero when errors are visible, the status label is wrong. If the denominator is zero, the rate window is shorter than the scrape interval. Run `promtool test rules` against a fixture that reproduces the incident, since it is the fastest way to confirm a rule change. For missing trace ids, check that the first line of the request handler runs inside `runWithTrace` and that no library creates a new async context before it.

## Best practices

- Define the SLI as a ratio of good events to all events, and write it down with the SLO.
- Use histograms for latency, with bucket bounds that include the SLO threshold.
- Keep label values bounded and documented. Put identifiers in logs and traces.
- Use multi-window burn-rate alerts for pages and a slower alert for tickets.
- Test alert rules with `promtool test rules` in CI, the same way you test code.
- Include the trace id in every log line and in error responses, so support can find the request.

## Frequently asked questions

**Do I need all three signals?** Not on day one. Metrics and an error-rate alert cover detection. Logs explain failures. Traces help when a request crosses several services. Add them in that order as the system grows.

**Why not page on every 5xx?** A single 5xx costs almost nothing. Pages are for user impact measured against the budget.

**Is a p99 of 500 ms good?** Only relative to the SLO. The number means nothing without the target and the route it describes.

## Interview questions

The four interview questions above cover metrics versus traces, burn-rate alerts, and diagnosing a slow tail. Practise answering each in under two minutes, then name one real example from a system you have operated.

## Practical assignment

Change the rule file for a 99.5% availability SLO. The new budget is 0.5%, so the fast-burn threshold becomes 14.4 × 0.005. Update the test file so that 2% errors fires the page and 0.4% errors does not. Run `promtool check rules` and `promtool test rules`, then write one paragraph explaining why 2% errors is a fast burn at 99.5% but not at 99.9%.

## Revision notes

- Histogram buckets are cumulative. Quantiles are interpolated, so they are estimates.
- Series count, not request count, drives metrics cost. Keep labels bounded.
- Burn rate = error ratio ÷ budget rate. 14.4 on 99.9% uses 2% of a 30-day budget per hour.
- Two windows and a `for` clause stop flapping and single-sample pages.
- Test alert rules with promtool. A wrong expectation can look like a wrong rule.
- Trace context must be set at the request boundary and carried explicitly across queues.

## Further reading

The references above cover Prometheus histograms and rule tests, the SRE Workbook's SLO alerting chapter, and OpenTelemetry's signal model. Read the SRE Workbook chapter before writing any burn-rate alert, since its window table is the source of the thresholds used here.
