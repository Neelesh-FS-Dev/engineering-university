---
id: S020
title: "Should logout actually log the user out when the session is a JWT?"
difficulty: intermediate
module: auth-security
scale_assumptions: "Hypothetical: a web application with 2 million users, sessions of 30 minutes idle, access tokens valid for 15 minutes; a user's account can be disabled by an administrator. Numbers are for this exercise."
status: drafted
---

## Problem

The team uses signed JWTs as session tokens. Users log out, but the token still works until it expires. An administrator who disables a compromised account finds that the attacker keeps access for up to 15 minutes.

## Constraints

- Logout and disable must take effect quickly.
- Most requests must not add a database round trip per check.
- Tokens must still be verifiable without a central lookup for every request.

## Naive approach

Issue a 24-hour JWT with no server-side state and rely on expiry.

## Why it fails

A signed token is valid until its expiry, whatever happens on the server. Logout that only deletes the token on the client leaves a copy usable by anyone who saw it. A long expiry widens the window.

## Possible solutions

1. **Short-lived access tokens plus a server-side session or refresh token.** Access tokens last minutes; logout revokes the refresh token, so no new access token is issued. The window is the remaining life of the access token. Lesson L007 describes this pattern.
2. **Token denylist** keyed by token ID, checked on each request. Effective but reintroduces a lookup per request.
3. **Opaque session IDs** stored in Redis, checked per request. Simple revocation; one fast lookup per request.

Use option 1 with a short access-token life. Use option 3 when immediate revocation matters more than a stateless design.

## Recommended architecture

- Access token: signed, 10 to 15 minutes, carries no permissions that change often.
- Refresh token: opaque, rotated on each use, stored hashed, revocable.
- Disabling an account revokes all its refresh tokens and records the time; a check on sensitive routes compares the token's issue time with the revocation time.

## Execution flow

1. Login issues an access token and a refresh token.
2. Access token expires; the client refreshes, and the old refresh token is replaced.
3. Logout or disable revokes the refresh token family; the access token dies within minutes, or immediately on sensitive routes if the issue-time check is used.

## Trade-offs

- Refresh-token rotation needs storage and careful handling of reuse. Detected reuse should revoke the whole family.
- Checking issue time against a revocation list adds a lookup on sensitive routes only.

## Edge cases

- **Clock skew** between servers can make tokens look expired early. Allow a small leeway.
- **Token stolen before logout.** It works until expiry; this is the residual risk the short lifetime limits.

## Failure recovery

- If the revocation store is unavailable, sensitive routes fail closed and other routes rely on the short access-token life.

## Testing strategy

- Unit tests for token verification: wrong algorithm, expired, bad signature (`tests/auth.test.ts` covers these).
- An integration test: log out, then assert the refresh fails and the access token is rejected on a sensitive route after the revocation time.

## Interview cross-questions

1. Why not a long JWT? (Answer: it cannot be revoked before it expires.)
2. What does logout mean for a JWT? (Answer: revoking the server-side refresh capability, and waiting out or checking the short access token.)
3. Why hash the refresh token in storage? (Answer: a database leak then does not reveal usable tokens.)
