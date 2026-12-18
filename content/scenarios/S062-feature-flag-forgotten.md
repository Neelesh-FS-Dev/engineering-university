---
id: S062
title: "A feature flag from two years ago still controls checkout, and nobody knows which branch is live"
difficulty: intermediate
module: cicd-observability
scale_assumptions: "Hypothetical: 140 flags in code, 38 of them older than a year; checkout reads four flags; the flag service is queried on every request with a 60 second cache. Numbers are for this exercise."
status: drafted
---

## Problem

A release changed checkout. The new behaviour did not appear for some customers, and the team cannot tell which code path is live for them. A flag added for a test two years ago is still in the code, and removing it looks risky because nobody owns it.

## Constraints

- Flags must be removable without a deploy when they are still needed.
- Dead paths must be removed so the code reflects what runs.
- Ownership must be clear for every flag.

## Naive approach

Leave flags in place and rely on the flag service's dashboard.

## Why it fails

Flags that are never removed multiply the code paths. Each combination of flags is a state the team does not test. The dashboard shows values, not the code that depends on them.

## Possible solutions

1. **Owner and expiry on every flag**, stored with the flag definition. CI fails when a flag passes its expiry date, as [Project P10](/projects/P10) describes.
2. **Flag inventory** generated from code, listing where each flag is read, with the owner and the age.
3. **Removal as part of the feature's definition of done**: once a flag is fully rolled out, a follow-up change deletes the branch that is no longer used.

Use all three. The expiry forces the removal, the inventory shows what depends on each flag, and the definition of done makes removal routine.

## Recommended architecture

- Flag definitions in a file in the repository, reviewed like code.
- A check that every flag read in code exists in the definitions, and the reverse.
- A weekly report of flags past expiry.

## Execution flow

1. A new flag is added with an owner and an expiry of 60 days.
2. Rollout reaches 100 percent; the owner opens a removal change.
3. The removal deletes the flag definition and the dead branch in one change.

## Trade-offs

- Expiry dates produce churn; extend them with a recorded reason rather than removing them.
- A kill-switch flag for a risky dependency may need to stay longer; it should be labelled as permanent with its own review.

## Edge cases

- **A flag read by a service that is not in the repository.** The inventory must include external readers.
- **Flags nested inside other flags** make removal order matter; remove the inner one first.

## Failure recovery

- If removal breaks a path, restore the flag with the previous value and keep the branch until the owner fixes it.

## Testing strategy

- CI test: every flag in code has a definition, and no definition is past expiry.
- For each flag removed, a test that the surviving path is the one customers see.

## Interview cross-questions

1. Why do old flags hurt? (Answer: each one doubles the paths the team must reason about, and most combinations are untested.)
2. What is a kill switch? (Answer: a flag that turns off a risky feature without a deploy.)
3. Why put flags in the repository? (Answer: they are reviewed, versioned and checked by CI like other code.)
