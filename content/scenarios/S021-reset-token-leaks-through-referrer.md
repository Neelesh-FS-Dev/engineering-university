---
id: S021
title: "Password reset links leak to third-party analytics through the Referer header"
difficulty: intermediate
module: auth-security
scale_assumptions: "Hypothetical: 30,000 password resets per month; the reset page loads analytics and an image CDN; the reset token is valid for one hour in the URL. Numbers are for this exercise."
status: drafted
---

## Problem

A security review finds that reset tokens appear in the logs of a third-party analytics provider. The reset page puts the token in the URL, and the browser sends the full URL in the Referer header to every resource the page loads.

## Constraints

- Reset links must still work from email.
- The fix must not break users on older browsers.
- Tokens already exposed must be invalidated.

## Naive approach

Ask the analytics provider to strip query strings.

## Why it fails

Depending on a vendor setting is fragile. Other resources, browser extensions and proxies still see the URL. The token should not be in a place that is sent to third parties in the first place.

## Possible solutions

1. **Exchange the token on the first request, then redirect** to a page without it. The server validates the token and sets a short-lived, HttpOnly cookie scoped to the reset page; the URL is replaced with a clean one.
2. **Referrer-Policy: no-referrer** on the reset page, so the header is not sent at all. Combine with option 1.
3. **Expire the token on first use**, and invalidate it on the first page load even if the password is not yet set.

Use options 1 and 2 together. Option 3 limits exposure from logs that were already written.

## Recommended architecture

- Reset page responds with `Referrer-Policy: no-referrer` and `Cache-Control: no-store`.
- The token is hashed in the database and single-use.
- Tokens are bound to the account and a short expiry; reuse is rejected.

## Execution flow

1. The user opens the email link. The server validates the token, sets the cookie, and redirects to `/reset`.
2. The reset page loads without the token in the URL, so the Referer carries no secret.
3. The user submits a new password; the server consumes the token and invalidates other sessions.

## Trade-offs

- A redirect and cookie add a step; users on strict cookie settings need a clear error path.
- Single-use tokens fail if the user opens the link in two tabs; show a helpful message.

## Edge cases

- **Email link scanners** open the link and consume a single-use token. Use a confirmation page with a button, so a scanner's GET does not consume it.
- **Tokens already in logs.** Invalidate all outstanding reset tokens when the fix ships.

## Failure recovery

- If the cookie is blocked, the user requests a new link; the page explains why.

## Testing strategy

- Assert the reset page response has no token in any URL it loads.
- Assert a second use of the same token fails.
- Assert `Referrer-Policy` and `no-store` are present.

## Interview cross-questions

1. Why is the Referer header dangerous for tokens? (Answer: it carries the full URL of the page to any resource the page loads.)
2. Why use a confirmation page? (Answer: email scanners follow links with GET, which would consume a single-use token.)
3. Why hash the token in storage? (Answer: a database leak then exposes no usable tokens.)
