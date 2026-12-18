---
id: S096
title: "A canary is promoted because the error metric averaged out the bad minutes"
difficulty: advanced
module: cicd-observability
scale_assumptions: "Hypothetical: a canary at 5 percent of traffic runs for 30 minutes; the error rate averages 0.4 percent over the window, but the canary's error rate was 12 percent for the last 6 minutes; the stable version runs at 0.3 percent. Numbers are for this exercise."
status: drafted
---

## Problem

The canary was promoted to full traffic because its average error rate over the window looked close to the stable version. A late spike of errors, in the last six minutes, reached all users after promotion.

## Constraints

- A canary must fail on a late regression as well as an early one.
- The decision rule must be stated before the canary runs.
- Promotion must be reversible within minutes.

## Naive approach

Compare the average error rate over the window with a fixed threshold.

## Why it fails

An average hides a burst. Six minutes of high errors across 30 minutes of traffic is diluted. The rule did not check the end of the window or the ratio to stable.

## Possible solutions

1. **Compare the canary with stable over the same windows**, using the ratio, and fail if any window exceeds a limit, not only the average.
2. **Check the latest window** separately, so a late regression is not diluted.
3. **Use statistical tests** for small differences where traffic is large enough, and require a minimum request count before a decision.
4. **Automatic rollback** on the same rule, so a promotion can be reverted without a manual step.

Use 1 and 2 as the rule, 3 for confidence, and 4 for speed. Write the rule in the pipeline before the canary starts.

## Recommended architecture

- Rule evaluated every minute across sliding windows, comparing canary and stable.
- Minimum request count per window before the rule can fail or pass.
- Promotion and rollback are the same pipeline step with opposite arguments.

## Execution flow

1. The canary runs; each minute the rule compares the last five minutes of canary errors with stable.
2. At minute 24 the rule fails the canary: the last window's ratio exceeds the limit.
3. Rollback runs automatically and records the decision and the metrics used.

## Trade-offs

- Strict rules roll back healthy canaries on noise; the minimum request count and the ratio limit tune this.
- Short windows react faster but are noisier.

## Edge cases

- **Low traffic** produces too few requests for a decision; extend the window or use a larger canary.
- **Errors from a dependency** affecting both versions should not fail the canary; compare ratios.

## Failure recovery

- A promotion that went wrong is reverted by the same pipeline; the postmortem adds the window to the rule set.

## Testing strategy

- Replay the incident's metrics through the rule; assert it fails the canary.
- Replay a healthy canary's metrics; assert it passes.

## Interview cross-questions

1. Why does an average mislead? (Answer: a short bad period is diluted by a long good one.)
2. Why compare with stable? (Answer: a baseline shows whether the change caused the difference.)
3. Why state the rule before the run? (Answer: otherwise the decision bends to the result.)
