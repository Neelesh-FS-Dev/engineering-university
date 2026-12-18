---
id: S178
title: "A critical dependency vulnerability is in the scanner's report, but nobody reads the report because it lists 600 findings every day"
difficulty: intermediate
module: cicd-observability
scale_assumptions: "Hypothetical: a dependency scanner runs on every build and reports about 600 findings, most of them low severity or in unused code; a critical finding in a payment library was added to the list two weeks ago. Numbers are for this exercise."
status: drafted
---

## Problem

A critical vulnerability was reported in a payment dependency, and the report did not change how the team worked. The report is so noisy that people have stopped reading it, so the critical item went unnoticed for two weeks.

## Constraints

- Critical findings must reach a person quickly.
- Noise must drop without hiding real issues.
- Ownership of each finding must be clear.

## Naive approach

Ask engineers to read the full report each day.

## Why it fails

Six hundred findings a day cannot be read. Attention goes to the wrong items, and the important one is lost among them.

## Possible solutions

1. **Filter by severity and reachability.** Gate builds and alert only on findings that are high severity and in code the application actually calls.
2. **Suppress with a reason and an expiry**, so accepted risks are recorded and revisited, not silently ignored.
3. **Route findings to owners**, so a dependency's owner receives its alerts.
4. **Keep a daily digest** for the rest, reviewed weekly.

Use options 1 and 3 for alerts, option 2 for accepted risk, and option 4 for everything else.

## Recommended architecture

- Scanner policy: block on critical and reachable high findings.
- Alerts routed to the owning team with a service-level target for response.
- Suppressions stored in the repository with a reason and expiry date.

## Execution flow

1. The scanner finds the critical finding in a payment library that the service calls.
2. The build fails and an alert goes to the payment team.
3. The team upgrades or documents a justified suppression with an expiry.

## Trade-offs

- Reachability analysis is imperfect; some real issues may be filtered out, so the digest still lists them.
- Blocking builds on findings can stop releases; the policy needs an exception path with approval.

## Edge cases

- **Transitive dependencies** may need an upgrade of their parent package; route the finding to whoever owns the parent.
- **No fix available** requires a documented mitigation and an expiry.

## Failure recovery

- A missed critical finding triggers a review of the policy, not only of the person who missed it.

## Testing strategy

- Introduce a fake critical finding in a reachable dependency; assert the build fails and the owner is alerted.
- Assert suppressions without an expiry are rejected by CI.

## Interview cross-questions

1. Why does noise cause missed findings? (Answer: people stop reading reports that rarely contain actionable items.)
2. What makes a suppression acceptable? (Answer: a recorded reason, an owner and an expiry that forces review.)
3. What is reachability? (Answer: whether the vulnerable code path is actually used by the application.)
