---
id: P10
title: "Release pipeline with canaries and flags"
difficulty: advanced
modules: [cicd-observability, containers-kubernetes, aws-cloud]
summary: "Build a pipeline that tests, builds one immutable image, promotes it through staging to a canary with automatic rollback on bad metrics, and gates risky changes behind flags."
status: drafted
---

## Problem

Releases are infrequent, large and scary. The team wants small, frequent releases where a bad change is detected in minutes and reverted without a debate, and where risky logic can be switched off without a deploy.

## Requirements

- One build per commit, tagged with its SHA, promoted rather than rebuilt ([Lesson L021](/learn/cicd-observability/cicd-testing-and-release-safety)).
- Staging smoke tests, then a 5% canary.
- Automatic rollback when the canary's error rate or latency exceeds the stable version's by a set margin.
- Feature flags with an owner and an expiry date.
- Infrastructure described as code with a reviewed plan ([Lesson L020](/learn/aws-cloud/aws-cloud-architecture-and-terraform)).

## Architecture

- CI workflow (`.github/workflows/ci.yml` is the starting point) extended with build, push and promote jobs.
- Deployment as Kubernetes Deployments with rolling and canary strategies ([Lesson L019](/learn/containers-kubernetes/containers-and-kubernetes)).
- Metrics comparison between the canary and stable pods over a fixed window.
- Flag service with per-cohort rules and a kill switch.

## Key decisions to record

- Canary size from traffic volume, and how long the comparison window is.
- The margin that triggers rollback, and who may override it.
- Which changes must ship behind a flag.

## Milestones

1. Build job that pushes an immutable image; promotion job that retags without rebuilding.
2. Staging deploy with smoke tests.
3. Canary with the comparison and automatic rollback, tested with a deliberately bad build.
4. Flag definitions in code with an expiry check in CI.

## Tests to write

- The pipeline fails when a test fails and when the config has a syntax error.
- A deliberately slow canary is rolled back within the window.
- A flag past its expiry fails CI.
- The promoted image digest equals the tested one.

## Definition of done

A bad build is caught and rolled back in the test environment, every release records its SHA and the decision made, and the flag expiry check runs on every merge.

## Extensions

Progressive delivery across regions, and DORA metrics computed from the pipeline's history ([dora.dev](https://dora.dev/)).
