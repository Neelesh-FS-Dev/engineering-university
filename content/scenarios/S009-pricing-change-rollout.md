---
id: S009
title: "A new pricing rule is correct in tests and wrong for one product family in production"
difficulty: intermediate
module: cicd-observability
scale_assumptions: "Hypothetical: 40,000 checkouts per hour; the new rule changes prices for every product; one product family (about 3% of sales) has a rounding edge case that tests did not cover. Numbers are for this exercise."
status: drafted
---

## Problem

A pricing change passed every test and was deployed to all customers at once. Within an hour, support reports wrong totals for one product family. The team must stop the damage, correct the prices, and change how they release pricing changes.

## Constraints

- Customers already charged the wrong amount must be identified and corrected.
- The fix must be possible without a full rollback if other products are correct.
- The release process should catch this class of error before it reaches all customers.

## Naive approach

Merge the change after review, deploy to every instance, and watch the error rate.

## Why it fails

- Error rate does not change for a wrong price; the request succeeds with a wrong number.
- The test suite covered the general rule but not the rounding edge case.
- Deploying to all instances at once left no group unaffected to compare with.

## Possible solutions

1. **Feature flag with a cohort rollout.** Put the new rule behind a flag. Enable it for internal users, then a small cohort, comparing the new total with the old total for the same cart (a shadow calculation) before any customer sees it.
2. **Shadow comparison metric.** Compute both prices for a sample of carts and alert on any difference that the rule does not explain.
3. **Property tests for money.** Generate many prices and quantities, and assert invariants such as totals equal the sum of line items, with rounding defined once.

Use option 1 for release control, option 2 to detect the problem, and option 3 to prevent it.

## Recommended architecture

- Pricing logic is a pure function with property tests.
- The flag decides which function prices the cart; both are available during the rollout.
- A dashboard shows the shadow difference rate by product family.

## Execution flow

1. The change ships dark. The flag is off for everyone.
2. Internal users see the new prices. The shadow comparison shows the rounding difference for one family.
3. The team fixes the rounding and adds a property test for it. The cohort rollout restarts at 1%, then 10%, then everyone, with the shadow difference at zero each step.
4. Customers charged the wrong amount are found by querying orders with a difference, and are refunded or credited.

## Trade-offs

- Shadow calculation doubles pricing work during the rollout.
- A flag that stays on for a long time creates two code paths to maintain; set an expiry.

## Edge cases

- **Carts that were priced under the old rule and paid later.** Decide which total the customer is charged, and document the rule.
- **Rounding that differs between the browser and the server.** Price on the server only; the browser shows what the server returns.
- **A flag change during a checkout.** Pin the price rule to the cart when it is created.

## Failure recovery

- Turning the flag off restores the old rule immediately, with no deploy.
- Corrections for affected customers are computed from the orders table, with a report reviewed by finance before refunds are sent.

## Testing strategy

- Property tests over random prices and quantities for the invariants.
- Golden tests for each product family with known correct totals.
- Replay last week's carts through both rules and assert the differences are the expected set.

## Interview cross-questions

1. Why do error-rate alerts miss this kind of bug? (Answer: the request succeeds; only a comparison with the expected value shows the error.)
2. Why ship behind a flag rather than rely on a canary? (Answer: a canary of traffic can still hit the edge case; the flag lets you choose exactly who sees the new rule, and removes it instantly.)
3. What is a shadow calculation? (Answer: computing the new result alongside the old one without showing it, and comparing.)
