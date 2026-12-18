---
id: L028
slug: load-testing-and-chaos-experiments
module: cicd-observability
order: 3
day: 26
title: "Load testing with k6 and small chaos experiments with retries"
summary: "How to write a load test whose thresholds measure what users feel, how a per-attempt failure rate differs from a per-shopper failure rate, and how to run a controlled fault-injection experiment that tests a retry policy. A k6 v2.4.0 script was run against a local checkout server in three conditions: no faults, 20% injected faults without retries, and 20% with three retries. The run is a local single-process experiment with 10 virtual users, not a capacity test and not a chaos test of production infrastructure."
difficulty: intermediate
prerequisites: [L021, L022]
tags: [load-testing, k6, thresholds, chaos-engineering, fault-injection, retries, backoff, slo, testing]
related: [L021, L022, L027]
status: drafted
quiz:
  - question: "Why track both http_req_failed and a per-iteration checkout_failed metric in this test?"
    options:
      - "Because k6 requires two metrics to run."
      - "Because retries make the per-attempt failure rate higher than what the user experiences, so each rate answers a different question."
      - "Because one of them is faster to compute."
      - "Because checkout_failed replaces the threshold."
    answer: 1
    explanation: "http_req_failed counts every HTTP attempt, including retries. checkout_failed counts whether the shopper's checkout ultimately succeeded. With retries the first can be high while the second is low, and the SLO is about the second."
  - question: "With an independent 20% failure chance per attempt and up to four attempts, what is the expected share of checkouts that fail finally?"
    options:
      - "20%"
      - "About 0.16%, because 0.2 to the fourth power is 0.0016."
      - "0%, because retries always succeed."
      - "4%, because there are four attempts."
    answer: 1
    explanation: "A checkout fails only if all four attempts fail, and independent failures multiply: 0.2 × 0.2 × 0.2 × 0.2 = 0.0016. Real failures are rarely independent, so measure rather than assume."
  - question: "What does a k6 exit code of 99 mean?"
    options:
      - "The script has a syntax error."
      - "The test ran but one or more thresholds were crossed."
      - "The server returned a 99 status."
      - "The machine ran out of memory."
    answer: 1
    explanation: "k6 exits with 0 when all thresholds pass and 99 when the run completes but a threshold fails. A CI job should treat that exit code as a failed gate."
interview:
  - question: "How would you design a load test for a checkout endpoint before a sale?"
    level: intermediate
    answer: "I would start from the expected peak rate and the SLO, then write a scenario that ramps to that rate and holds it, with thresholds on error rate and high-percentile latency measured per user action. I would run it against a production-like environment, watch the database and queue metrics alongside, and look for the point where latency bends upwards. The test proves nothing if the environment is much smaller than production or if the data is not realistic."
    signal_source: author
    follow_ups:
      - "Why is a p95 threshold more useful than an average?"
      - "What would you do if the test passes but the sale still fails?"
  - question: "A team adds retries to a service and the error dashboard looks better. What would you check?"
    level: advanced
    answer: "I would check whether the dashboard counts attempts or user outcomes, whether the retries are only on idempotent or safe operations, and whether they amplify load during an outage. Retries with no backoff and no jitter multiply traffic against a failing dependency. I would also check that a retry does not repeat a side effect such as a charge without an idempotency key."
    signal_source: author
    follow_ups:
      - "Why does full jitter help when many clients retry at once?"
      - "How would you test that a payment is not charged twice on retry?"
  - question: "What is chaos engineering, and how is it different from ordinary failure testing?"
    level: senior
    answer: "Chaos engineering states a hypothesis about steady-state behaviour, then injects a real fault in a controlled way to test it, starting with a small blast radius and a stop condition. Ordinary failure tests check a known case in code. Chaos experiments look for failures that only appear when several parts interact, such as a dependency slowing down while traffic is high. The discipline is in the hypothesis, the limit and the learning, not in the tool."
    signal_source: author
    follow_ups:
      - "What is a steady state for a checkout service?"
      - "When would you refuse to run a chaos experiment?"
references:
  - title: "Thresholds"
    source: "Grafana k6 documentation"
    url: "https://grafana.com/docs/k6/latest/using-k6/thresholds/"
    type: official-docs
    difficulty: intermediate
    language: en
    why: "Defines thresholds and the built-in and custom metrics the lab gates on, including Rate metrics."
  - title: "Running k6"
    source: "Grafana k6 documentation"
    url: "https://grafana.com/docs/k6/latest/get-started/running-k6/"
    type: official-docs
    difficulty: beginner
    language: en
    why: "Explains how k6 run executes a script and how the command reports results, which the lab's commands follow."
  - title: "Principles of Chaos Engineering"
    source: "principlesofchaos.org"
    url: "https://principlesofchaos.org/"
    type: article
    difficulty: intermediate
    language: en
    why: "Sets out steady state, the hypothesis, real-world events, blast radius and the rule of minimising harm that the lesson applies."
  - title: "Timeouts, retries and backoff with jitter"
    source: "AWS Builders' Library"
    url: "https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/"
    type: article
    difficulty: intermediate
    language: en
    why: "Explains why retries need backoff and jitter to avoid amplifying load, which the lab's retry loop is a simplified version of."
  - title: "Practical Test Pyramid"
    source: "Martin Fowler"
    url: "https://martinfowler.com/articles/practical-test-pyramid.html"
    type: article
    difficulty: beginner
    language: en
    why: "Places load and end-to-end tests in a test strategy, so the team knows which questions a load test can answer."
---

## What is it

A **load test** sends a controlled amount of traffic to a system and measures how it behaves. Its results are only meaningful against **thresholds**: pass or fail criteria such as "95% of requests finish in under 250 ms" and "less than 1% of checkouts fail". **Chaos engineering** is the practice of injecting a fault on purpose, in a controlled experiment, to test a hypothesis about how the system behaves when something goes wrong. A **retry policy** is one of the behaviours such an experiment checks.

## Why does it exist

Systems that pass unit tests still fail at volume: a connection pool runs out at 200 concurrent users, a cache stampede hits when a key expires, or a retry loop doubles the load on a dependency that is already struggling. Load testing finds those limits before a sale or launch. Chaos experiments find the failures that only appear when one part of the system is slow or broken while the rest keeps running.

## Prerequisites

Read [L021, CI/CD, the test pyramid and safe releases](cicd-testing-and-release-safety.md) for where load and end-to-end tests fit in a pipeline and why they are slower and more fragile than unit tests. Read [L022, observability, metrics, logs, traces and SLOs](observability-metrics-logs-traces-and-slos.md) for the SLO and error-budget vocabulary used in the thresholds.

## How it works internally

**Virtual users and iterations.** k6 runs a JavaScript function in a pool of virtual users (VUs). Each VU runs the function repeatedly, and each run is an iteration. With `vus: 10` and 15 seconds, the script ran 1,480 iterations in the baseline. Throughput comes out of the latency and the sleep in each iteration, so the number of iterations is an output, not an input.

**Metrics and thresholds.** k6 records built-in metrics such as `http_req_duration` and `http_req_failed`. A `Rate` metric like `checkout_failed` can be added in the script. Thresholds are expressions on those metrics, for example `rate<0.01`. When a threshold is crossed, k6 reports it and exits with code 99.

**Per-attempt versus per-outcome.** `http_req_failed` counts each HTTP request, so a retried request adds one failed attempt for each failed try. `checkout_failed` is recorded once per iteration, from the final status. The lab gates on both, because they answer different questions.

**Retries.** The retry loop tries up to `RETRIES + 1` times and sleeps `0.05 × attempt` seconds between tries. This is a linear back-off. The AWS builder's article recommends exponential back-off with jitter, which spreads retries across time and clients. The lab's linear version is simpler and shows the same accounting.

**Fault injection.** `labs/load/server.mjs` has a `/chaos` endpoint that sets a failure ratio and an added latency. Each `/checkout` request returns `503` with that probability. The switch lets one test run change the fault without restarting the server.

## Step-by-step execution flow

1. Start the checkout server locally on port 3200. Its fault ratio is 0 at start.
2. Run the baseline: 10 VUs for 15 seconds, no retries.
3. Set the fault ratio to 0.2 with `POST /chaos?fault=0.2`.
4. Run the same test with no retries. Expect about 20% of requests and 20% of iterations to fail.
5. Set the fault ratio to 0.2 again and run with three retries. Expect `http_req_failed` to stay near 20% and `checkout_failed` to fall to about 0.16%.
6. Reset the fault ratio to 0 and stop the server.

## Architecture

```
k6 (10 VUs) ── GET /checkout ──► checkout server (node, port 3200)
     │                                  │
     │                                  └─ fault ratio (set via POST /chaos)
     │                                  └─ added latency (set via POST /chaos)
     └─ thresholds: http_req_duration p95, http_req_failed, checkout_failed
```

The k6 process and the server are on the same machine, so network latency is effectively zero and the numbers are not realistic for a deployment.

## Real-world analogy

A fire drill tests whether people know where to go. A load test is a fire drill with a crowd. A chaos experiment is a drill in which one exit is blocked on purpose, to see whether the building still empties in time. The drill is only useful if someone writes down beforehand what "in time" means and stops the drill if it becomes dangerous.

## Practical example

The lab files are `labs/load/checkout.js` (k6 script) and `labs/load/server.mjs` (checkout server with fault injection). Tool version: k6 v2.4.0 on darwin/arm64. The server ran on `127.0.0.1:3200`. Each run used 10 VUs for 15 seconds.

| Experiment | Fault ratio | Retries | Iterations | Attempts | `checkout_failed` | `http_req_failed` | p95 duration | k6 exit |
|---|---|---|---|---|---|---|---|---|
| E1 baseline | 0 | 0 | 1,480 | 1,480 | 0.00% (0 of 1,480) | 0.00% | 1.57 ms | 0 |
| E2 faults, no retries | 0.2 | 0 | 1,342 | 1,342 | 20.86% (280 of 1,342) | 20.86% | 0.96 ms | 99 |
| E3 faults, 3 retries | 0.2 | 3 | 1,300 | 1,597 | 0.00% (0 of 1,300) | 18.59% (297 of 1,597) | 0.90 ms | 99 |

Reading the results:

- **E1** passes every threshold. The baseline is clean, so the later failures are caused by the injected faults.
- **E2** fails both failure thresholds. The observed 20.86% is close to the injected 20%, which shows the fault injection works as configured.
- **E3** passes the threshold on `checkout_failed` and fails the one on `http_req_failed`. Both results are correct. The retries turn 20% failed attempts into 0 failed checkouts in this sample. The expected final failure rate under independence is 0.2⁴ ≈ 0.16%, which is about 2 of 1,300 iterations, and the run found none, which is within noise for this sample size. The attempts per iteration were 1,597 ÷ 1,300 ≈ 1.23, close to the 1.25 predicted by 1 + 0.2 + 0.04 + 0.008.
- The p95 latency stayed under 2 ms in all runs. That is because the server does no work. It says nothing about a real checkout.

The latency injection option was not used in these runs, so no conclusion is drawn about timeouts or slow dependencies.

What was not run: a capacity test at production scale; a test against a real database or payment provider; killing processes, partitioning the network or failing a zone; any run against shared or production systems.

## Production-level code

The two failure metrics are recorded separately, so the threshold on the user outcome is not hidden by retries:

```js
const checkoutFailed = new Rate('checkout_failed');

export const options = {
  thresholds: {
    http_req_duration: ['p(95)<250'],
    checkout_failed: ['rate<0.01'],
    http_req_failed: ['rate<0.01'],
  },
};

// inside the default function:
checkoutFailed.add(!ok);
```

The retry loop stops at the first non-5xx response and waits longer between attempts:

```js
for (let attempt = 0; attempt <= RETRIES; attempt++) {
  res = http.get(`${BASE}/checkout`);
  if (res.status < 500) break;
  sleep(0.05 * (attempt + 1));
}
```

A production retry policy needs more: exponential back-off with full jitter, a retry budget so retries cannot exceed a fixed share of traffic, a rule that retries only idempotent operations or those carrying an idempotency key, and a circuit breaker for a dependency that keeps failing. [L027](../microservices-events/distributed-transactions-and-resilience.md) covers those patterns, and the repository's `src/lib/resilience.ts` has a jittered retry helper and a circuit breaker.

## Trade-offs

- **Local versus shared environments.** A local run is fast, repeatable and safe to break. It cannot show behaviour that depends on the network, shared databases or real data.
- **Strict versus realistic thresholds.** Tight thresholds catch regressions early but fail on noise. Thresholds that are set after seeing the results prove nothing. Set them from the SLO before the run.
- **Retries versus load.** Retries improve per-request success and add load when the dependency is already failing. Retry budgets and back-off reduce that effect.
- **Fault injection in code versus infrastructure.** The lab's fault switch is simple and reproducible. Infrastructure chaos tools exercise real failure modes, but are harder to control and need a stop condition.

## Performance implications

Each VU holds a connection and a goroutine or thread in k6; ten VUs is a sanity check, not a load. The number of iterations is limited by latency plus sleep, so a slow system runs fewer iterations in the same time, which is itself a signal. For realistic load, generate arrival rates with `constant-arrival-rate` rather than fixed VUs, so the rate does not drop when the system slows down.

## Security considerations

Load tests should run only against systems you own or are authorised to test. Use test accounts and test payment methods, and never send real payments. The fault-injection endpoint in this lab must never be deployed to production: it lets any caller break the service. Keep test credentials out of scripts and read them from the environment.

## Scalability considerations

The test's ability to load a system is bounded by the load generator. Run k6 on a machine with enough CPU and network, or distribute it across several machines, and check that the generator itself is not the bottleneck. Measure the system's own resources during the test, because the limit is often a database connection pool or a queue, not the HTTP layer.

## Common mistakes

- Setting thresholds after seeing the results, so the test confirms whatever happened.
- Gating only on per-attempt errors, which hides whether users succeeded, or only on final outcomes, which hides a retry storm.
- Using fixed VUs when you mean a fixed arrival rate.
- Running a load test against a shared environment without telling anyone.
- Calling a local run a capacity test.
- Injecting a fault with no hypothesis, no stop condition and no way to measure steady state.

## Edge cases and failure scenarios

- **Retries hide a real outage.** With retries the final failure rate can look fine while the dependency is down. Watch the attempt rate as well.
- **Failures are not independent.** A real outage causes many consecutive failures, so the independence estimate of 0.2⁴ is far too optimistic. Measure the outcome during an actual fault, not from the formula.
- **The generator is the bottleneck.** If k6 cannot send the requested rate, the system appears fine. Check the generator's own metrics.
- **Thresholds on empty data.** A test that records no samples for a metric can pass that threshold trivially. Check that the metric has values before trusting a pass.
- **Fault leaks into the next test.** If the fault switch is not reset, the next run starts broken. Reset state at the start of each experiment.

## Debugging and troubleshooting

If a threshold fails, read the summary for which metric crossed and by how much, then compare the per-attempt and per-outcome numbers before changing code. If the failure rate is near the injected rate, the fault injection works and the policy is not catching it. If the p95 is high with a low error rate, look at queueing in the system under test. To check the fault switch, call `/chaos` with `GET` and read the returned JSON before a run. If k6 reports the process as slow, reduce VUs and check the generator's CPU.

## Best practices

- Write the hypothesis and the thresholds in the test file before running it.
- Gate on user-visible outcomes, and record attempts separately.
- Use arrival-rate scenarios for realistic load, and ramp slowly.
- Run chaos experiments with a small blast radius, a stop condition and an observable steady-state metric.
- Keep fault-injection code out of production builds.
- Store test results so a regression can be compared with the previous run.

## Frequently asked questions

**Is a passing k6 run enough for a launch?** No. It shows the system meets the thresholds for the scenario you wrote, in the environment you ran it in. It does not show that the scenario is realistic.

**What is the difference between load and stress testing?** Load testing checks behaviour at the expected rate. Stress testing pushes past it to find the breaking point. Both use the same tools.

**Do I need a chaos tool?** Not to start. A fault switch in a test environment, as in this lab, answers the first questions. Dedicated tools help when you need repeatable experiments against real infrastructure.

## Interview questions

The three questions above cover designing a load test, the risk of retries, and what chaos engineering adds to failure testing. For each, describe the steady-state metric you would watch and the stop condition you would set.

## Practical assignment

Extend `labs/load/server.mjs` to use the `latencyMs` setting. Run three experiments: 0 ms, 200 ms with no retries, and 200 ms with a timeout of 100 ms per request. Add a threshold on p95 of `http_req_duration` at 250 ms, and say which experiment fails and why. Then change the k6 retry loop to exponential back-off with jitter, and record whether the attempts per iteration change.

## Revision notes

- Thresholds are pass or fail criteria set before the run; k6 exits 99 when one is crossed.
- Per-attempt failure and per-outcome failure differ once retries exist. Gate on the outcome.
- With independent 20% failures and four attempts, the expected final failure rate is 0.16%.
- Fault injection is a controlled experiment with a hypothesis and a stop condition, not a random outage.
- The lab's runs were local, single-process, 10 VUs. They say nothing about production capacity.

## Further reading

Read the k6 thresholds page before writing any gate. Read the AWS article on retries and jitter before adding a retry loop to a service, and the Principles of Chaos Engineering before running any experiment on shared infrastructure.
