---
id: S034
title: "Several API calls refresh the access token at once and the user is logged out"
difficulty: advanced
module: react-native
scale_assumptions: "Hypothetical: a mobile app whose screen loads six API calls at once; access tokens last 15 minutes and expire while the app is in the background; refresh tokens rotate on each use. Numbers are for this exercise."
status: drafted
---

## Problem

After returning from the background, the home screen makes six requests. The access token has expired, so each request triggers a refresh. The first refresh rotates the refresh token, so the others present a token that is no longer valid, and the server logs the user out.

## Constraints

- Only one refresh may run at a time.
- Requests waiting for the refresh must then be retried with the new token.
- Reuse of an old refresh token must still be treated as a security signal.

## Naive approach

Each request that gets 401 calls the refresh endpoint and retries.

## Why it fails

Rotation means each refresh token works once. Concurrent refreshes race: the second and later requests present the consumed token. Most servers treat that as token theft and revoke the whole session family, as described in [Lesson L007](/learn/auth-security/authentication-tokens-and-authorization).

## Possible solutions

1. **Single-flight refresh.** The first 401 starts a refresh and stores its promise; every other request waits for that promise and then retries with the new token.
2. **Refresh before expiry** when the app comes to the foreground, so the requests do not see 401 at all.
3. **Grace period on the server** for the previous refresh token, so a near-simultaneous reuse returns the new token. Useful as a backstop, but it weakens reuse detection slightly.

Use option 1 in the client, option 2 as an improvement, and option 3 only if the provider requires it.

## Recommended architecture

- A token manager module that owns refresh state.
- All API calls go through it; it returns a valid token or waits for the in-flight refresh.
- Refresh failure clears credentials and routes to sign-in.

## Execution flow

1. Six requests get 401.
2. The first starts the refresh; the other five attach to its promise.
3. The refresh succeeds; the five retry with the new access token, and the first retries too.

## Trade-offs

- Single-flight adds shared state in the client that needs tests.
- A grace period on the server can let a stolen token work briefly.

## Edge cases

- **Refresh fails with a network error** (not a revoked token). Retry the refresh; do not sign the user out.
- **App killed during refresh.** On restart the stored refresh token may be the old one; the server's reuse detection then signs the user out, which is acceptable.

## Failure recovery

- A confirmed revocation clears stored tokens and shows sign-in with an explanation.

## Testing strategy

- Fire six requests with an expired token in one tick; assert exactly one refresh call and six successful retries.
- Fail the refresh with a network error; assert the user is not signed out.

## Interview cross-questions

1. Why does rotation make concurrent refreshes dangerous? (Answer: each refresh token is valid once, so the second presentation looks like reuse.)
2. What does single-flight mean? (Answer: concurrent callers share one in-flight operation.)
3. Why is reuse detection valuable? (Answer: it reveals a stolen token and lets the server revoke the session family.)
