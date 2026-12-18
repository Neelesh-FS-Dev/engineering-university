---
id: S111
title: "A malicious page changes a user's notification email by submitting a hidden form"
difficulty: intermediate
module: auth-security
scale_assumptions: "Hypothetical: a settings form changes the account's email with a POST; the session cookie has no SameSite attribute; about 2 million active sessions. Numbers are for this exercise. Describes a defensive review."
status: drafted
---

## Problem

A user who visits another page while logged in has their email changed by a hidden form on that page. The browser sends the session cookie automatically, so the server accepts the change.

## Constraints

- State-changing requests must come from the application, not from other sites.
- The fix must not break legitimate forms or API clients.
- Sessions must keep working across normal navigation.

## Naive approach

Check the Referer header.

## Why it fails

Referer can be missing for privacy reasons and is not reliable as a control. It is a weak signal, not a proof of origin.

## Possible solutions

1. **SameSite cookies.** Set `SameSite=Lax` or `Strict` on the session cookie, so the browser does not send it on cross-site POST requests. The [MDN Set-Cookie reference](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie) explains the `SameSite` modes.
2. **Anti-CSRF token** in each form, bound to the session, and checked on every state-changing request.
3. **Re-authentication for sensitive changes** such as email, which asks for the password or a second factor.

Use option 1 as the baseline, option 2 for forms, and option 3 for the most sensitive actions.

## Recommended architecture

- Session cookie with `SameSite=Lax`, `HttpOnly` and `Secure`.
- CSRF token on forms and on any endpoint that accepts cookies for writes.
- Email change sends a confirmation to the old address and requires recent authentication.

## Execution flow

1. The malicious page submits a form to the settings endpoint; the browser does not send the session cookie cross-site under `Lax`.
2. The request arrives without a session; it is refused.
3. A legitimate form includes the CSRF token and the cookie; it succeeds.

## Trade-offs

- `SameSite=Strict` can log users out when they follow links from email; `Lax` is the usual compromise.
- CSRF tokens add handling to every form.

## Edge cases

- **Top-level navigations with GET** must not change state; keep writes on POST.
- **Older browsers** with incomplete SameSite support need the token as well.

## Failure recovery

- An unexpected email change triggers the notice to the old address, which gives the owner a way to reverse it.

## Testing strategy

- A cross-site form post to the settings endpoint is refused.
- A same-site request with the token succeeds.
- A change to the email sends a notification to the previous address.

## Interview cross-questions

1. Why is Referer not enough? (Answer: it can be absent or stripped, so it cannot prove the request's origin.)
2. What does SameSite change? (Answer: whether the browser sends the cookie on cross-site requests.)
3. Why require re-authentication for email? (Answer: an email change can take over the account through password reset.)
