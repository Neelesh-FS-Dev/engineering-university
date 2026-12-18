---
id: S061
title: "On-call receives 140 pages a week, and most of them are for brief spikes that recover on their own"
difficulty: intermediate
module: cicd-observability
scale_assumptions: "Hypothetical: 12 services; alerts fire when a five-minute error rate exceeds 1 percent; most spikes last under two minutes; the SLO is 99.9 percent success over 30 days. Numbers are for this exercise."
status: drafted
---

## Problem

Engineers are paged constantly for short error spikes that clear before anyone can act. Real incidents are then acknowledged late because people have started to ignore pages.

## Constraints

- A real outage must page within five minutes.
- Pages should map to user impact, not to raw noise.
- Changing alerts must not hide a slow burn of errors.

## Naive approach

Raise the threshold from 1 percent to 5 percent.

## Why it fails

A higher fixed threshold misses real degradations that stay under it. It also does not say how much error budget the team has spent, so the alert has no link to what the users experience.

## Possible solutions

1. **Burn-rate alerts** tied to the SLO. Page when the error budget is being spent fast enough to exhaust it within hours, and open a ticket for slow burns. The approach is described in Google's [SRE Workbook chapter on alerting on SLOs](https://sre.google/workbook/alerting-on-slos/).
2. **Require the condition to persist**, for example for several consecutive windows, so brief spikes do not page.
3. **Remove alerts with no action.** Every page needs a runbook step; an alert without one becomes a dashboard panel.

Use option 1 as the paging rule, option 2 as a guard, and option 3 as a cleanup. Option 1 also covers the slow burn that a fixed threshold misses.

## Recommended architecture

- Two windows per SLO: a fast window for pages and a slow window for tickets.
- A dashboard showing remaining error budget per service.
- A weekly review of pages: each one is labelled actionable or not.

## Execution flow

1. A spike of 3 percent errors lasts two minutes; the fast window does not reach the paging burn rate, so no page is sent.
2. A real outage burns budget at 14 times the allowed rate for ten minutes; the fast window pages.
3. A slow regression at 2 times the allowed rate opens a ticket that the team reviews the next day.

## Trade-offs

- Burn-rate alerts are harder to explain than a threshold; the runbook must say what the numbers mean.
- The SLO must exist and be agreed, which takes a conversation with product owners.

## Edge cases

- **Low traffic services** have few requests per window, so one error can look like a large rate. Set a minimum request count.
- **Dependencies** failing cause errors that the service cannot fix; the alert should say so in the runbook.

## Failure recovery

- If a real outage is missed, add a test case to the alert rule set and review the window lengths.

## Testing strategy

- Replay a month of past incidents and spikes against the new rules; check which pages would have fired.
- Assert every paging alert links a runbook.

## Interview cross-questions

1. What is a burn rate? (Answer: how fast the error budget is spent compared with the rate that would use it exactly over the SLO window.)
2. Why use two windows? (Answer: a short window catches fast outages, a long one catches slow burns.)
3. Why require an action for each page? (Answer: a page nobody can act on trains people to ignore pages.)
