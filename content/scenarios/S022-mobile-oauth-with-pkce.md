---
id: S022
title: "A mobile app uses OAuth with a client secret embedded in the binary"
difficulty: intermediate
module: auth-security
scale_assumptions: "Hypothetical: a mobile app with 400,000 installs; sign-in through a third-party identity provider; the app cannot keep a secret. Numbers are for this exercise."
status: drafted
---

## Problem

The app's OAuth configuration includes a client secret. Anyone can unpack the app and read it, then use it to impersonate the app against the identity provider. The team asks how mobile apps should sign users in.

## Constraints

- The app must sign in through the provider and get tokens for the API.
- No secret may be needed to prove the app is genuine.
- Sign-in must work with the system browser, not an embedded web view that users cannot verify.

## Naive approach

Keep the client secret in the app and use the standard authorisation code flow with it.

## Why it fails

Anything shipped in the app is public. A secret in a mobile binary is a configuration value, not a secret. An attacker who extracts it can request tokens as the app.

## Possible solutions

1. **Authorisation code flow with PKCE.** The app generates a random verifier, sends its hash (the challenge) with the request, and proves possession of the verifier when exchanging the code. An intercepted code is useless without the verifier. The protocol is in [RFC 7636](https://www.rfc-editor.org/rfc/rfc7636).
2. **Use the system browser** (for example an authentication session API) rather than an embedded web view, so the user sees the real provider page.
3. **Redirect URIs registered exactly**, with the platform's app-link mechanism, so other apps cannot receive the code.

Use all three. The current OAuth security guidance in [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700) recommends PKCE for public clients.

## Recommended architecture

- App: PKCE with S256, system browser session, exact redirect URI.
- API: validates the provider's access token or issues its own session; never trusts the app's claim of identity.
- Secret rotation is not needed for the app, because the app holds no secret.

## Execution flow

1. The app creates a verifier and challenge, and opens the system browser to the authorisation endpoint.
2. The user signs in; the provider redirects to the app's registered URI with a code.
3. The app exchanges the code with the verifier. If the verifier does not match, the exchange fails.

## Trade-offs

- PKCE adds a few lines to the app and a round trip is unchanged.
- Refresh tokens on a device need secure storage, such as the platform keychain.

## Edge cases

- **A code intercepted by another app** on Android through an unregistered scheme. Use verified app links.
- **Old app versions** using the secret. Revoke that client and require an update with a clear message.

## Failure recovery

- If the secret was exposed in a released binary, rotate the client configuration on the provider and ship a PKCE version with a forced upgrade.

## Testing strategy

- Unit test the verifier and challenge generation against the RFC test vector.
- An integration test: an exchange without the verifier fails.
- Check the released binary does not contain the old secret, as a release gate.

## Interview cross-questions

1. Why can a mobile app not keep a secret? (Answer: the binary is distributed to every user and can be inspected.)
2. What does PKCE stop? (Answer: an attacker who intercepts the authorisation code cannot exchange it without the verifier.)
3. Why not an embedded web view? (Answer: the app can see the credentials typed into it and users cannot verify the domain.)
