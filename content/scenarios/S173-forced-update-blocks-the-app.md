---
id: S173
title: "A forced-update screen traps users who cannot install the new version because their device is out of storage"
difficulty: intermediate
module: react-native
scale_assumptions: "Hypothetical: the app shows a blocking update screen when its version is below the server's minimum; about 1 percent of users cannot install because storage is full; the minimum version is raised in an urgent security release. Numbers are for this exercise."
status: drafted
---

## Problem

The security release raised the minimum supported version. Users below the minimum see a blocking screen with only an update button. Users who cannot install the update are locked out of their data entirely.

## Constraints

- Security requirements must be enforced for the most risky cases.
- Users must be able to reach their data or at least export it.
- The block must have a documented reason and an override.

## Naive approach

Block every version below the new minimum.

## Why it fails

Blocking everyone who cannot update removes access for users with a valid reason, and the business loses them. The block also does nothing for the users who can update but have not yet done so.

## Possible solutions

1. **Stage the minimum** with a grace period and a reminder, and block only after the grace period for the affected risk.
2. **Limit the block to the risky functions**, such as sending payments, while read-only access to data continues.
3. **Provide a way to export data** and a clear path to free space, for users who cannot update.
4. **Server-side enforcement** for the risky operations, so a restriction does not depend on the screen.

Use options 1 and 2 for product design, 3 for users who are stuck, and 4 for the actual protection.

## Recommended architecture

- Minimum versions per feature, not one global minimum.
- Server rejects risky operations from versions below the required level.
- Read-only mode and export remain available.

## Execution flow

1. The release sets a grace period; users see reminders.
2. After the grace period, payment operations require the new version; reading the app stays available.
3. A user who cannot update sees the reason and the option to export their data.

## Trade-offs

- Per-feature minimums are more complex to manage than one version number.
- Server enforcement needs to know client versions reliably.

## Edge cases

- **Users offline** cannot be prompted; their risky operations are refused when they reconnect.
- **Store availability** for an update in some regions can delay installs; the grace period should reflect that.

## Failure recovery

- If the block is too broad, lower the minimum for the affected feature on the server, without a new release.

## Testing strategy

- A version below the minimum: assert read access works and risky operations return a clear version error.
- Assert the update screen shows the grace period and the export option.

## Interview cross-questions

1. Why block only risky features? (Answer: the security need is specific, and a broad block harms users without adding protection.)
2. What is the protection that matters? (Answer: server-side refusal of the risky operations.)
3. Why offer export? (Answer: a user who cannot update must still be able to reach their own data.)
