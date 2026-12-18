---
id: S103
title: "A single cross-site scripting bug lets an attacker read the access token stored in local storage"
difficulty: intermediate
module: auth-security
scale_assumptions: "Hypothetical: a web app stores its access and refresh tokens in local storage; a comment field rendered an unescaped value; the bug affects any user who views the comment. Numbers are for this exercise."
status: drafted
---

## Problem

A stored comment containing script runs for every viewer. The script reads the tokens from local storage and sends them elsewhere, so the attacker can act as any viewer.

## Constraints

- The XSS bug must be fixed at its source.
- Tokens must be protected even if another XSS bug appears later.
- Login must still work across page loads.

## Naive approach

Sanitise the comment input on save and consider the problem solved.

## Why it fails

Input rules miss cases, and output contexts differ. Escaping at save time breaks when the same text is rendered somewhere else. Local storage is also readable by any script on the page, so any future bug exposes tokens.

## Possible solutions

1. **Escape output by default** in the rendering framework, and avoid raw HTML insertion except through a sanitiser with a strict allow-list.
2. **Keep tokens out of script reach.** Store the refresh token in an HttpOnly cookie, so page scripts cannot read it. The access token can live in memory and be refreshed by the cookie.
3. **Content Security Policy** that disallows inline scripts and restricts sources, limiting what an injected script can do. The [OWASP XSS prevention cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html) covers output encoding and CSP.

Use all three. Escaping removes this bug, the HttpOnly cookie protects the long-lived credential, and CSP limits the next one.

## Recommended architecture

- Refresh token in an HttpOnly, Secure, SameSite cookie with a narrow path.
- Access token held in memory and refreshed on load.
- CSP header with no inline script and a nonce for the framework's own scripts.

## Execution flow

1. The page loads; the client calls the refresh endpoint, which uses the cookie and returns an access token.
2. The access token lives in memory; a script injected later cannot read a long-lived credential.
3. Logout clears the cookie on the server ([Scenario S020](/scenarios/S020)).

## Trade-offs

- Memory-held access tokens are lost on reload; the refresh call restores them.
- Cookies need CSRF protection on the refresh endpoint.

## Edge cases

- **Third-party scripts** that need a CSP exception must be reviewed; each one is a trust decision.
- **Rich text** needs a sanitiser; allow-list tags and attributes.

## Failure recovery

- If a token leak is suspected, revoke the refresh family and require sign-in.

## Testing strategy

- A test that a stored script in a comment does not execute.
- Assert the refresh token cookie has HttpOnly, Secure and SameSite set.
- Assert the CSP header is present on HTML responses.

## Interview cross-questions

1. Why is local storage risky for tokens? (Answer: any script on the page, including injected ones, can read it.)
2. What does HttpOnly stop? (Answer: page scripts reading the cookie; the browser still sends it automatically.)
3. Why keep an XSS fix and a CSP? (Answer: escaping fixes the bug; CSP limits damage from future bugs.)
