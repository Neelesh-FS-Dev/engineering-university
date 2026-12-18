---
id: S194
title: "After logout, the app keeps calling the refresh endpoint every second, draining battery and hammering the server"
difficulty: intermediate
module: auth-security
scale_assumptions: "Hypothetical: a client retries any 401 by calling the refresh endpoint and then the original request; after logout, the refresh token is gone, so every request returns 401 and triggers another refresh; the polling screen makes a request each second. Numbers are for this exercise."
status: drafted
---

## Problem

After logout, a screen that polls for updates gets a 401 every second. The client's handler responds to each 401 by trying to refresh, which fails, and then retries the original request, which fails again. The loop never ends.

## Constraints

- A failed refresh must end the session cleanly.
- Retries must be bounded.
- Logged-out clients must stop polling.

## Naive approach

Add a short delay between retries.

## Why it fails

The loop continues forever at a slower rate. The client still treats a missing session as a temporary problem.

## Possible solutions

1. **Treat a failed refresh as a sign-out**, clearing local credentials and navigating to sign-in, rather than retrying.
2. **Retry each request once** after a successful refresh, and never after a failed one.
3. **Stop polling on sign-out** by cancelling the timers and requests that belong to the session.
4. **Server-side limits** on repeated 401s from one client, as a backstop.

Use options 1, 2 and 3 for the client. Option 4 protects the server from any client that misbehaves.

## Recommended architecture

- One refresh handler with a state machine: refreshing, signed in, signed out.
- A single retry per request after a successful refresh.
- Sign-out clears all session-scoped timers and in-flight requests.

## Execution flow

1. A request returns 401; the refresh handler tries once.
2. The refresh fails with an invalid token; the handler signs the user out and stops.
3. Polling timers are cancelled; no further requests are made.

## Trade-offs

- Signing out on any refresh failure can sign out a user during a temporary network problem; distinguish network errors from rejected tokens ([Scenario S034](/scenarios/S034)).
- Cancelling timers needs a clear ownership model in the code.

## Edge cases

- **Concurrent requests** during the failed refresh must all stop, not each attempt their own refresh.
- **Background tasks** that run after sign-out must check the session before calling the API.

## Failure recovery

- A client that loops anyway is limited by the server's rate limit on 401 responses, which returns 429 with a clear message.

## Testing strategy

- Log out, then let the polling screen run; assert one refresh attempt, then no further requests.
- Fail the refresh with a network error; assert the user is not signed out.

## Interview cross-questions

1. Why is a failed refresh different from a network failure? (Answer: a rejected token means the session is over; a network error is temporary.)
2. Why retry once? (Answer: a second retry cannot succeed if the first refresh was rejected, so further retries only add load.)
3. What should sign-out stop? (Answer: every timer and request that belongs to the session.)
