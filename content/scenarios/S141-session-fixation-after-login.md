---
id: S141
title: "An attacker who planted a session ID in a victim's browser can use the account after the victim logs in"
difficulty: advanced
module: auth-security
scale_assumptions: "Hypothetical: the session identifier is set before login and kept after login; the attacker can set a cookie on the victim's browser through a subdomain. Numbers are for this exercise. Describes a defensive design review."
status: drafted
---

## Problem

The application issues a session ID for anonymous visitors and keeps the same ID after the user signs in. An attacker who knows that ID, and can place it in the victim's browser, becomes logged in as the victim once they sign in.

## Constraints

- The session must change when privilege changes.
- Logged-out and logged-in sessions must be separate.
- The fix must not break existing sessions abruptly.

## Naive approach

Expire anonymous sessions quickly.

## Why it fails

A short anonymous lifetime narrows the window but does not stop the attack. The ID that matters is the one kept after login.

## Possible solutions

1. **Issue a new session identifier at login** and invalidate the old one, so anything set before login is useless.
2. **Store only server-side state** keyed by the new identifier; reject identifiers the server did not issue.
3. **Set cookies with `HttpOnly`, `Secure` and a restrictive domain**, so a sibling subdomain cannot set them, as the [OWASP session management guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) recommends.

Use option 1 as the core fix. Options 2 and 3 reduce the means of planting a session.

## Recommended architecture

- Login regenerates the session identifier and copies only the necessary state.
- Cookies scoped to the exact host, not a parent domain.
- Sessions bound to a server-side record that tracks the authentication event.

## Execution flow

1. An anonymous visitor gets session ID A.
2. The user signs in; the server creates ID B with the authenticated state and deletes A.
3. The attacker's copy of A has no authority.

## Trade-offs

- Regeneration at login and logout adds a small amount of work.
- Shared-domain cookies are sometimes needed for multi-host apps; scope them with care.

## Edge cases

- **Single sign-on** redirects that set cookies in several steps must regenerate once at the end.
- **Remember-me tokens** are a separate credential and need the same treatment.

## Failure recovery

- If fixation is found, revoke all sessions created before the fix and ask users to sign in again.

## Testing strategy

- Set a known session ID, log in, and assert the ID changed and the old one is rejected.
- Assert the session cookie has `HttpOnly`, `Secure` and no broad domain.

## Interview cross-questions

1. What is session fixation? (Answer: an attacker fixes the victim's session identifier before login, so the victim's login gives the attacker access.)
2. Why regenerate on login? (Answer: the authenticated session must start from an identifier the attacker never knew.)
3. Why scope cookies to a host? (Answer: a sibling subdomain must not be able to set the session cookie.)
