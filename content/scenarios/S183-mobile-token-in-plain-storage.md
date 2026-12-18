---
id: S183
title: "A stolen phone's backup exposes the app's refresh token, because it was stored in plain preferences"
difficulty: intermediate
module: auth-security
scale_assumptions: "Hypothetical: a mobile app keeps its refresh token in a plain key-value preference store; device backups include that store; refresh tokens last 90 days. Numbers are for this exercise. Describes a defensive review."
status: drafted
---

## Problem

The refresh token is stored in an unencrypted preference file, which is included in device backups. Anyone who can read a backup can use the token to obtain new access tokens for up to 90 days.

## Constraints

- Tokens must be protected at rest on the device.
- Sign-in must continue to work across app restarts.
- The protection must match the platform's facilities.

## Naive approach

Obfuscate the stored value.

## Why it fails

Obfuscation is reversible by anyone who reads the app's data. It gives no real protection to a backup or a rooted device.

## Possible solutions

1. **Store tokens in the platform's secure storage**, such as the iOS Keychain or Android Keystore-backed storage, which the platforms provide for credentials.
2. **Exclude sensitive data from backups** where the platform allows it, so the token does not leave the device in a backup.
3. **Shorter refresh lifetimes** and rotation, so a stolen token has a short useful life ([Scenario S020](/scenarios/S020)).
4. **Bind sessions to the device** where the server can detect a changed device.

Use options 1 and 2 together. Option 3 limits the damage. Option 4 adds detection.

## Recommended architecture

- Refresh token in secure storage; access token in memory.
- Backup exclusion for any file that still holds sensitive values.
- Server revocation on sign-out and on reported loss.

## Execution flow

1. Sign-in stores the refresh token in secure storage.
2. A backup contains no readable token.
3. Sign-out or a reported loss revokes the token on the server.

## Trade-offs

- Secure storage has platform-specific behaviour, including on reinstall and after device changes; test each.
- Backup exclusion can cause a user to sign in again after restoring a device.

## Edge cases

- **Keystore keys lost** after a device reset make stored tokens unreadable; the app must fall back to sign-in.
- **Rooted or compromised devices** can still expose protected data; rotation limits the impact.

## Failure recovery

- A reported lost device is revoked from the account's session list ([Scenario S142](/scenarios/S142)).

## Testing strategy

- Assert the refresh token is not written to a plain preference file in a test build.
- Restore a backup in a test device and assert the token is not usable without secure storage.

## Interview cross-questions

1. Why isn't obfuscation protection? (Answer: the app's data can be read, so anything reversible can be reversed.)
2. What does secure storage add? (Answer: keys held by the platform, so the stored value is unreadable without them.)
3. Why exclude from backups? (Answer: backups move data off the device and often outlive the device's own protection.)
