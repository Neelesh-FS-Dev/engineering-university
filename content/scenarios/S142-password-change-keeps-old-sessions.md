---
id: S142
title: "A user changes their password after a suspected breach, but the attacker's session stays logged in for weeks"
difficulty: intermediate
module: auth-security
scale_assumptions: "Hypothetical: a web app with long-lived refresh sessions; users may have several devices; password change updates the stored hash only. Numbers are for this exercise."
status: drafted
---

## Problem

After a user changes their password, an attacker who stole a session token keeps access. The change updated the hash, but existing sessions and refresh tokens still work.

## Constraints

- Other devices of the same user should be signed out when the password changes.
- The user who made the change must stay signed in on the current device.
- Revocation must take effect quickly.

## Naive approach

Update the hash and let sessions expire.

## Why it fails

Sessions are independent credentials. Changing the password does not invalidate them unless the server checks something that changed.

## Possible solutions

1. **Revoke all other sessions** when the password changes, keeping only the session that made the change.
2. **Store a credential version** on the account and check it on each session, so a change invalidates older sessions without listing them.
3. **Notify the user** and show active sessions so they can review and revoke manually.

Use options 1 or 2 for enforcement and option 3 for visibility.

## Recommended architecture

- Account has a credential version incremented on password change.
- Sessions record the version at issue; checks compare the two.
- A list of sessions in the account settings with revoke actions.

## Execution flow

1. The user changes the password; the version increments and the current session is re-issued.
2. The attacker's session carries the old version and is rejected on its next check.
3. The user sees the sign-out on other devices and can review sessions.

## Trade-offs

- A version check adds a comparison per request, usually against cached account data.
- Forced sign-out on other devices is inconvenient for legitimate users; the message must explain why.

## Edge cases

- **Password reset** should also increment the version, since it is a credential change.
- **Refresh tokens** must be revoked along with sessions.

## Failure recovery

- If the attacker's access is suspected, revoke all sessions and require sign-in on each device.

## Testing strategy

- Create two sessions, change the password from one, and assert the other is rejected.
- Assert the current session remains valid after the change.

## Interview cross-questions

1. Why does a password change not end sessions by default? (Answer: sessions are separate credentials and nothing links them to the password.)
2. What does a credential version do? (Answer: it lets a single change invalidate every older credential cheaply.)
3. Why keep the current session? (Answer: the user who made the change should not be logged out in the middle of it.)
