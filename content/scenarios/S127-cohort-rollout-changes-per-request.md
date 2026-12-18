---
id: S127
title: "A 10 percent rollout shows some users the new feature on one page and the old one on the next"
difficulty: intermediate
module: cicd-observability
scale_assumptions: "Hypothetical: a feature flag with a 10 percent rollout assigned randomly on each request; the feature changes checkout layout; users see mixed experiences within one session. Numbers are for this exercise."
status: drafted
---

## Problem

Each page request rolls the random number again. A user sees the new checkout on one page and the old one on the next, and support cannot explain it. Metrics for the experiment are also muddled, because users appear in both groups.

## Constraints

- A user must see one consistent experience for the whole experiment.
- The assignment must be stable across devices where the user is logged in.
- The rollout must be possible to change without a deploy.

## Naive approach

Evaluate the flag with a random value on each request.

## Why it fails

Assignment is per request, not per user. Each user is mixed across both variants, and the comparison measures noise.

## Possible solutions

1. **Sticky assignment by identity.** Hash the user ID with the flag name to get a stable bucket from 0 to 99, and enable the feature for buckets below the rollout percentage.
2. **Persist the assignment** in a cookie or the account for anonymous users, so the decision holds even if the hash input changes.
3. **Use the same bucket for analytics**, so the experiment's groups match what users saw.

Use option 1 with the hash of a stable identifier, and option 3 for the measurement. Option 2 matters for anonymous users.

## Recommended architecture

- Bucket = hash(flag name, user ID) mod 100, computed in one function.
- Flag definitions with percentage, owner and expiry ([Scenario S062](/scenarios/S062)).
- Analytics events include the variant.

## Execution flow

1. A user with bucket 7 sees the new checkout while the rollout is at 10 percent.
2. Every page in the session gives the same answer.
3. Raising the rollout to 20 percent includes everyone in buckets below 20, and nobody who was in the feature is removed.

## Trade-offs

- Hashing needs a stable identifier; anonymous users need a cookie.
- Increasing the rollout only adds users; reducing it removes them, which should be a deliberate decision.

## Edge cases

- **Users who clear cookies** become anonymous again and may change group; track how often.
- **Multiple flags** on the same user should use different hash salts to avoid correlated assignment.

## Failure recovery

- A fast rollback sets the percentage to zero, and every user returns to the old experience on the next request.

## Testing strategy

- Assert the same user gets the same answer on a thousand calls.
- Assert the share of users in the feature is within a tolerance of the percentage over a large sample.

## Interview cross-questions

1. Why is per-request randomness wrong? (Answer: each user is split across variants, so the experience is inconsistent and the comparison is meaningless.)
2. Why salt the hash per flag? (Answer: otherwise the same users are always in the same buckets for every experiment.)
3. What must analytics record? (Answer: the variant each user actually saw.)
