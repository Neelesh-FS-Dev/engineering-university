---
id: S098
title: "A new release crashes on older Android versions because it calls an API that did not exist yet"
difficulty: intermediate
module: react-native
scale_assumptions: "Hypothetical: 6 percent of active devices run an Android version below the newly used API level; crash rate on those devices rose from 0.1 to 4 percent after release. Numbers are for this exercise."
status: drafted
---

## Problem

After a release, crash reports spike on older devices. The new code calls a platform API that only exists on newer versions, and the call is not guarded.

## Constraints

- Older supported devices must keep working.
- The fix must be shipped quickly, since crashes are visible.
- Future API use must be checked before release.

## Naive approach

Raise the minimum supported OS version so older devices stop receiving the update.

## Why it fails

It cuts off users who cannot upgrade, and it does not stop the crash for devices that remain supported. It also takes effect only for new installs and updates, depending on the store.

## Possible solutions

1. **Feature check before the call.** Check whether the API is available on the current platform, and use a fallback if not.
2. **Hotfix release** with the guard, then remove the old path once the minimum version is raised deliberately.
3. **Lint and compile checks** that flag APIs above the minimum supported level, so the problem is caught in review.

Use option 1 for the immediate fix and option 3 for prevention.

## Recommended architecture

- A platform capability module that exposes features as booleans, used by the screens.
- Minimum SDK and deployment target written down and enforced in CI.
- Crash reporting segmented by OS version.

## Execution flow

1. The crash report shows the failing call on a specific OS version.
2. The hotfix wraps the call in a capability check with a fallback that uses the older behaviour.
3. Crash rate returns to baseline on the next release.

## Trade-offs

- Fallbacks add code paths that need tests.
- A raised minimum version is a product decision; it should be made with usage data.

## Edge cases

- **Native modules** may depend on the same API internally; check their minimum versions too.
- **Devices with custom ROMs** may report the version incorrectly; the feature check is more reliable than the version number.

## Failure recovery

- A staged rollout limits exposure; halt it when the crash rate rises on any version segment.

## Testing strategy

- Run the screen on an emulator at the minimum supported version; assert no crash.
- A CI check that fails when new code uses APIs above the minimum level without a guard.

## Interview cross-questions

1. Why check the capability rather than the version? (Answer: the feature is what the code needs, and version numbers can be unreliable.)
2. What does a staged rollout add? (Answer: a way to stop a bad release before it reaches all users.)
3. Why segment crash reports by version? (Answer: a problem on one old version is invisible in the overall average.)
