---
id: L021
slug: cicd-testing-and-release-safety
module: cicd-observability
order: 1
day: 21
title: "CI/CD, the test pyramid and safe releases"
summary: "What a continuous integration pipeline must prove before code merges, how to shape the test suite (unit, integration, end-to-end) so it is fast and trustworthy, how to find and remove flaky tests, and how to release safely with canaries, feature flags and rollbacks. The repository's CI workflow is linted with actionlint and its test suite was run five times to check stability."
difficulty: intermediate
prerequisites: [L012, L019, L015]
tags: [ci, cd, testing, test-pyramid, flaky-tests, canary, feature-flags, rollback, github-actions, dora]
related: [L019, L020, L027]
status: drafted
quiz:
  - question: "What does the test pyramid recommend as the largest group of tests?"
    options:
      - "End-to-end browser tests."
      - "Fast unit tests, with fewer integration tests and fewest end-to-end tests."
      - "Manual tests."
      - "Load tests."
    answer: 1
    explanation: "Unit tests are fast and pinpoint failures. End-to-end tests are slow and fragile, so they cover only the critical paths."
  - question: "A test passes locally and fails randomly in CI. What is the most likely cause?"
    options:
      - "CI is slower, so the test is wrong."
      - "The test depends on timing, shared state, the clock or test order, so its result is not deterministic."
      - "CI has a bug in the compiler."
      - "The test must be deleted."
    answer: 1
    explanation: "A flaky test has nondeterministic inputs. Common causes are fixed sleeps, shared databases, real clocks, and tests that depend on running order."
  - question: "What is the main advantage of a canary release over a full rollout?"
    options:
      - "It is faster to deploy everywhere."
      - "A small share of traffic meets the new version first, so a bad release is detected while most users are unaffected."
      - "It removes the need for monitoring."
      - "It avoids rollbacks."
    answer: 1
    explanation: "Canaries limit the blast radius. Metrics from the canary decide whether the rollout continues or reverts."
interview:
  - question: "What does a good CI pipeline for a service check, and in what order?"
    level: intermediate
    answer: "Fast checks first so feedback is quick: dependency install with a lock file, lint and type checks, unit tests, then integration tests against real dependencies in containers, then a build that produces an immutable artifact. Security scans (dependencies, secrets, images) run alongside. The artifact built once is promoted through environments rather than rebuilt, so what was tested is what is deployed. Failing any stage blocks the merge, and the pipeline runs on every pull request."
    signal_source: author
    follow_ups:
      - "Why build the artifact once and promote it?"
      - "How do you keep CI fast as the test suite grows?"
  - question: "How do you handle a flaky test in a team that merges many times a day?"
    level: advanced
    answer: "Detect it: track failure rates per test over time and rerun failing tests on the same commit to separate flakes from real failures. Contain it: quarantine the test so it does not block merges, but keep it visible and assign an owner with a deadline. Fix the cause: replace fixed sleeps with waiting for a condition, inject clocks, isolate data per test, and remove order dependence. Delete the test if it no longer protects anything. Never silently retry until green, because that hides real bugs."
    signal_source: author
    follow_ups:
      - "What is the difference between retrying and quarantining?"
      - "How do you test code that depends on time?"
  - question: "How would you roll out a change that alters how orders are priced?"
    level: advanced
    answer: "Put the new logic behind a feature flag and deploy the code dark. Enable it for internal users, then a small cohort, comparing the new and old price for the same orders (shadow calculation) and checking error rates, latency and business metrics against defined thresholds. Expand in steps, with a kill switch that disables the flag without a deploy. Keep the old path until the new one is proven, then remove the flag. Database changes that the new code needs are deployed in a backward-compatible order: expand, migrate, then contract."
    signal_source: author
    follow_ups:
      - "How do you avoid two versions of the logic disagreeing?"
      - "What if the new pricing is wrong only for a rare case?"
references:
  - title: "The Practical Test Pyramid"
    source: Martin Fowler
    url: https://martinfowler.com/articles/practical-test-pyramid.html
    type: article
    difficulty: intermediate
    why: "Why the suite should have many fast unit tests and few slow end-to-end tests."
  - title: "Eradicating Non-Determinism in Tests"
    source: Martin Fowler
    url: https://martinfowler.com/articles/nonDeterminism.html
    type: article
    difficulty: intermediate
    why: "The sources of flaky tests (time, concurrency, external services) and how to remove them."
  - title: "Canarying Releases"
    source: Google SRE Workbook
    url: https://sre.google/workbook/canarying-releases/
    type: book
    difficulty: advanced
    why: "How to choose canary size, compare metrics and decide to proceed or roll back."
  - title: "Feature Toggles"
    source: Martin Fowler
    url: https://martinfowler.com/bliki/FeatureToggle.html
    type: article
    difficulty: intermediate
    why: "The types of toggles and why they need expiry and removal."
  - title: "Parallel Change (expand and contract)"
    source: Martin Fowler
    url: https://martinfowler.com/bliki/ParallelChange.html
    type: article
    difficulty: intermediate
    why: "The expand, migrate and contract sequence for compatible schema and API changes."
  - title: "DORA: software delivery performance metrics"
    source: DORA (Google Cloud)
    url: https://dora.dev/
    type: official-docs
    difficulty: beginner
    why: "The four delivery measures: deployment frequency, lead time, change failure rate and time to restore."
  - title: "Using jobs in a workflow"
    source: GitHub Docs
    url: https://docs.github.com/en/actions/using-jobs/using-jobs-in-a-workflow
    type: official-docs
    difficulty: beginner
    why: "How jobs run on fresh runners and how dependencies between jobs are declared."
  - title: "Events that trigger workflows"
    source: GitHub Docs
    url: https://docs.github.com/en/actions/using-workflows/events-that-trigger-workflows
    type: official-docs
    difficulty: beginner
    why: "The push and pull_request triggers used by the workflow in this repository."
  - title: "Security hardening for GitHub Actions"
    source: GitHub Docs
    url: https://docs.github.com/en/actions/security-guides/security-hardening-for-github-actions
    type: official-docs
    difficulty: intermediate
    why: "Least-privilege tokens, pinning actions and protecting secrets in pipelines."
  - title: "actionlint"
    source: GitHub (rhysd)
    url: https://github.com/rhysd/actionlint
    type: repo
    difficulty: beginner
    why: "The static checker used to lint the workflow file in this lab."
---

## What is it

Continuous integration (CI) runs an automated check on every change: it installs dependencies, verifies the code and runs the tests, and blocks the change if any check fails. Continuous delivery (CD) takes a verified build and moves it toward production through environments, with controls that decide when and how it reaches users. Together they shorten the time between writing code and learning whether it works.

## Why does it exist

Without automation, confidence depends on whoever remembered to run the tests. Bugs that reach production cost more to fix than bugs caught in review. Releases that happen rarely are large and risky; releases that happen often are small and easier to reverse. CI and CD make small, frequent, verified changes the normal path.

## Prerequisites

- You should know what a unit, integration and end-to-end test is, and how the API contract is tested ([Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting)).
- The container image and Kubernetes rollout concepts from [Lesson L019](/learn/containers-kubernetes/containers-and-kubernetes) are the release target.
- The WebSocket tests in [Lesson L015](/learn/realtime/websockets-and-realtime-systems) show a timing-sensitive test in practice.

## How it works internally

**The pipeline.** A pipeline is a sequence of jobs triggered by events such as a push or a pull request. Each job runs on a fresh machine, so builds are reproducible when dependencies are pinned by a lock file. A job fails the pipeline on a non-zero exit code; that is the only contract the pipeline relies on.

**The test pyramid.** Many fast unit tests test pure logic. Fewer integration tests check a module with its real dependencies, such as a database in a container. A small number of end-to-end tests drive the whole application through its interface. Higher layers are slower, more fragile and more expensive to diagnose, so each layer should cover what the layer below cannot.

**Determinism.** A test is reliable when the same code always gives the same result. Sources of nondeterminism are real time, random numbers without a seed, shared databases and global state, network calls to live services, fixed sleeps that race with the code under test, and test order.

**Artifacts and promotion.** Build once. The build produces an image or package with an immutable identifier, such as a commit SHA. The same artifact moves through test, staging and production. Rebuilding per environment means production runs something nobody tested.

**Release strategies.** A rolling update replaces instances gradually. A blue-green release runs two full environments and switches traffic. A canary sends a small share of traffic to the new version and compares its metrics with the old one before expanding. Feature flags separate deployment (code reaches production) from release (users see the feature).

**Rollback and migrations.** A rollback redeploys a previous artifact. It is safe only if the database schema is compatible with both versions. The standard approach is expand-migrate-contract: add new columns or tables first, move code and data, and remove the old ones only after no version needs them.

## Step-by-step execution flow

For a change to the booking API:

1. A developer opens a pull request. The CI workflow runs on the pull request.
2. The job checks out the code, installs dependencies with `npm ci`, and runs the content validation, the type check, the tests and the build.
3. A test fails on a timing assumption. The pull request is blocked. The author fixes the test to wait for a condition rather than a fixed delay.
4. The pull request merges. The pipeline builds an image tagged with the commit SHA and pushes it to the registry.
5. The image is deployed to staging. Smoke tests run. The same image is then deployed to production as a canary at 5% of traffic.
6. Error rate and latency for the canary are compared with the stable version for 15 minutes. If they stay within thresholds, the rollout expands. If not, the canary is removed and the team is alerted.

## Architecture

```mermaid
flowchart LR
  PR[Pull request] --> CI[CI: install, validate, typecheck, test, build]
  CI -->|pass| M[Merge to main]
  M --> B[Build image, tag with SHA]
  B --> REG[(Registry)]
  REG --> ST[Staging: smoke tests]
  ST --> CAN[Production canary 5%]
  CAN -->|metrics ok| FULL[Full rollout]
  CAN -->|metrics bad| RB[Rollback]
```

Each gate is a point where the pipeline can stop the change. The rollback path exists before it is needed.

## Real-world analogy

An airline's pre-flight checklist and staged takeoff. Each check (systems, fuel, instruments) must pass before the next step, and the same aircraft is checked each time rather than a different one. New procedures are first flown with a small load and monitored; if the instruments misbehave, the flight is turned back rather than pressed on.

## Practical example

The repository now has a CI workflow at `.github/workflows/ci.yml`. It runs on pushes to `main` and on pull requests, cancels superseded runs for the same branch, and runs the same commands a developer runs locally: `npm ci`, `npm run validate`, `npm run typecheck`, `npm test` and `npm run build`.

Checks performed in this lab:

| Check | Result |
|---|---|
| `actionlint` on the workflow file | No findings, exit 0 |
| `npm ci` from the lock file | Installed; only install-script warnings |
| `npm run typecheck` | No errors |
| `npm test`, five consecutive runs | Same result each time: 66 of 67 passing, with the one failure described below |

The one failure is `tests/content.test.ts`, which reports an unknown lesson id. It fails until this lesson exists, which is the intended behaviour of a content gate. The workflow itself has not run on GitHub: nothing has been pushed.

## Production-level code examples

Two rules that remove the most common sources of flakiness. The first waits for a condition with a deadline, instead of a fixed sleep:

```ts
// Waits until predicate() is true or the deadline passes. Replaces sleep(500) guesses.
export async function waitFor(predicate: () => boolean, { timeoutMs = 2000, intervalMs = 10 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error(`condition not met within ${timeoutMs} ms`);
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}
```

The second injects time so tests do not depend on the wall clock. The rate limiter in [Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting) already takes a `now` function for this reason, and its tests advance a fake clock.

The integration tests in this repository still use fixed `wait()` calls in some places, for example in `tests/realtime.integration.test.ts`. They passed in five runs, but they are the first place to look if a flake appears. Replacing those waits with `waitFor` is the next improvement.

## Trade-offs

- **Speed versus coverage.** A bigger suite catches more and takes longer. Run fast checks on every commit and slower suites on merge or nightly.
- **Strict gates versus merge speed.** Blocking on everything protects main but slows people down. Block on what matters and make the rest visible.
- **Canary versus blue-green.** Canaries limit exposure but need good metrics to judge them. Blue-green is simpler to reason about but doubles capacity during the switch.
- **Feature flags versus branches.** Flags let you ship code dark, at the cost of flag clutter and two code paths to maintain until they are removed.

## Performance implications

- Cache dependencies in CI (the workflow uses `cache: npm`). Install time often dominates short pipelines.
- Run independent jobs in parallel. Lint, type check and unit tests do not depend on each other.
- Keep integration tests focused. Each one that starts a database adds seconds.
- Measure pipeline duration over time; a slow pipeline changes how people behave.

## Security considerations

- Give CI the least permission it needs. The workflow above sets `contents: read`.
- Do not print secrets in logs. Use the platform's secret store and short-lived tokens; prefer OIDC federation to long-lived cloud keys ([Lesson L020](/learn/aws-cloud/aws-cloud-architecture-and-terraform)).
- Pin third-party actions to a version or commit, and review what they run.
- Scan dependencies and container images in the pipeline, and fail on critical findings.
- Protect the main branch: require the CI job to pass and a review before merge.

## Scalability considerations

- A monorepo needs path filters or affected-project detection, so a change to one package does not run every suite.
- Test parallelism (sharding a suite across machines) keeps pipelines fast as the suite grows.
- Build caches for containers reduce repeated work; see the layer order in [Lesson L019](/learn/containers-kubernetes/containers-and-kubernetes).
- Deployment frequency is limited by how quickly you can detect problems. Faster, better signals allow more releases.

## Common mistakes

- **Rebuilding for each environment.** Production runs untested code.
- **Retrying flaky tests until green.** Real bugs pass as flakes.
- **Testing mostly end to end.** The suite becomes slow and fragile.
- **Shared test databases.** Tests interfere with each other.
- **Canaries without metrics.** A canary that nobody watches is a full rollout with a delay.
- **Migrations that break the previous version.** A rollback then fails.

## Edge cases and failure scenarios

- **CI passes but production fails.** Usually a difference in configuration, data or scale. Keep environments as similar as practical, and test with production-shaped data where allowed.
- **Pipeline secret rotated.** Deployments fail until the secret is updated. Use a store that supports rotation without a code change.
- **Rollback during a migration.** If the migration removed a column the old version reads, rollback breaks. Use expand-migrate-contract.
- **Flag left on forever.** The old path rots and removing it becomes risky. Set an expiry date for each flag.
- **Canary sees too little traffic to judge.** A 1% canary of a low-traffic service may show no signal for hours. Set the canary size from the traffic volume.

## Debugging and troubleshooting

1. **Read the first failing step.** Later steps often fail as a consequence.
2. **Reproduce locally with the same commands.** The workflow runs `npm ci` and the scripts; run them in order.
3. **Check for flakiness.** Rerun the failing test on the same commit. A test that fails only sometimes is a flake, not a regression.
4. **Compare environments.** Differences in Node version, locale, timezone or file system case sensitivity explain many CI-only failures.
5. **Check the release metrics.** For a bad release, compare the canary's error rate and latency with the stable version over the same time window.

## Best practices

- Run the same checks in CI and locally, with one command per check.
- Keep the test pyramid shaped like a pyramid.
- Make tests deterministic: waits with deadlines, injected clocks, isolated data.
- Build once, promote the artifact, and tag it with an immutable identifier.
- Use canaries and feature flags, with metrics and kill switches defined before the release.
- Use expand-migrate-contract for schema changes.
- Track deployment frequency, lead time, change failure rate and time to restore. The [DORA research programme](https://dora.dev/) describes these four measures.

## Frequently asked questions

**How many tests should I have?** Enough that a change in a critical path is caught before release, and few enough that the suite runs in minutes. Coverage percentage is a weak signal on its own.

**Should CI run on every commit or only on pull requests?** Both are common. Running on pull requests protects the main branch; running on main after merge catches anything that slipped past.

**Is continuous deployment the same as continuous delivery?** Delivery means every change could be released on demand. Deployment means every passing change goes to production automatically. Delivery is the more common goal.

**Do I need end-to-end tests at all?** Yes, for the few flows that must work: sign-in, checkout, the main user journey. Keep them small in number and stable.

## Interview questions

**Q: What does a good CI pipeline check, and in what order?**
Install from a lock file, lint and type check, unit tests, integration tests with real dependencies, then build an immutable artifact. Scans run alongside. Fail fast, and promote the same artifact through environments.

**Q: How do you handle a flaky test?**
Detect it by reruns and failure statistics, quarantine it with an owner and a deadline, fix the cause (waits, clocks, shared data, order), or delete it. Do not retry until green.

**Q: How would you roll out a change to order pricing?**
Behind a feature flag, deployed dark. Shadow-calculate, enable for internal users and then cohorts, watch metrics against thresholds, keep a kill switch, and remove the flag once proven.

## Practical assignment

1. Run `actionlint .github/workflows/ci.yml` and fix any finding you add to the workflow.
2. Run `npm test` ten times and record any failure. For each failure, identify whether it is a flake and the cause.
3. Replace one fixed `wait()` in `tests/realtime.integration.test.ts` with `waitFor`. Check that it still passes ten times in a row.
4. Add a job that runs the tests on Node 20 and Node 22 in a matrix. Explain what the matrix catches and what it costs.
5. Write a rollout plan for a risky change with stages, metrics, thresholds and the rollback step, in one page.

## Revision notes

- CI checks every change; CD moves a built artifact toward production through gates.
- Test pyramid: many unit tests, fewer integration tests, few end-to-end tests.
- Flaky tests come from time, shared state, fixed sleeps and order. Fix causes; do not retry blindly.
- Build once and promote the same immutable artifact.
- Canary with metrics, feature flags with kill switches, expand-migrate-contract for schema changes.
- DORA measures: deployment frequency, lead time, change failure rate, time to restore.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
