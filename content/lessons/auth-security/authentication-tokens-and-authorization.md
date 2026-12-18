---
id: L007
slug: authentication-tokens-and-authorization
module: auth-security
order: 1
day: 7
title: "Authentication, sessions, tokens and authorisation"
summary: "How a server proves who a user is, how sessions and signed tokens differ, why password storage needs a slow salted hash, how OAuth 2.0 delegates sign-in, and where authorisation checks must happen."
difficulty: intermediate
prerequisites: [L001]
tags: [auth, sessions, jwt, oauth, oidc, password-hashing, rbac, owasp, security]
related: [L001]
status: drafted
quiz:
  - question: "Why must a password be stored with a slow, salted hash such as scrypt rather than a fast hash such as SHA-256?"
    options:
      - "Fast hashes cannot produce 256-bit output."
      - "A salt prevents identical passwords from producing identical hashes, and a slow hash makes guessing expensive if the database leaks."
      - "scrypt encrypts the password so it can be decrypted later."
      - "SHA-256 is not available in Node.js."
    answer: 1
    explanation: "Salts defeat precomputed tables and identical-password matching. A memory-hard, slow function raises the cost of offline guessing after a leak. Fast hashes let an attacker test billions of guesses per second on commodity hardware."
  - question: "A JWT's payload says role=admin. Why is that not enough to trust it?"
    options:
      - "JWT payloads are always encrypted and cannot be read."
      - "Anyone can read a JWT payload; trust comes only from a valid signature, checked with the expected algorithm, plus expiry and audience checks."
      - "JWTs cannot contain role claims."
      - "Admins must be checked in the database, never in a token."
    answer: 1
    explanation: "A JWT is signed, not encrypted, so the payload is readable by anyone. The verifier must check the signature with the algorithm the server expects, then check exp and the intended audience. A role claim is a convenient cache of permissions, but it stays valid until the token expires, so revocation and sensitive actions need a fresh check."
  - question: "In OAuth 2.0 with PKCE for a mobile app, what does the code_verifier protect against?"
    options:
      - "Password guessing on the sign-in page."
      - "An attacker who intercepts the authorisation code and tries to exchange it for tokens."
      - "Expired refresh tokens."
      - "Cross-site scripting in the browser."
    answer: 1
    explanation: "PKCE binds the authorisation code to a secret that only the client knows. An intercepted code is useless without the verifier, which is sent only in the token request."
interview:
  - question: "What is the difference between authentication and authorisation, and where should each check run?"
    level: beginner
    answer: "Authentication establishes who the caller is. Authorisation decides whether that identity may perform a specific action on a specific resource. Authentication happens at the edge, when a session or token is created and checked on each request. Authorisation must happen at the point where the resource is accessed, in the service or the database layer that owns it, not only in the user interface or at the gateway. A route guard that hides a button is a usability feature, not a control; the server must check again."
    signal_source: author
    follow_ups:
      - "What is an IDOR bug, and how does it relate to this?"
      - "Where do RBAC and ABAC policies fit?"
  - question: "Session cookies or JWTs for a web app? Argue one side."
    level: intermediate
    answer: "For a first-party web app, server-side sessions with an HttpOnly, Secure, SameSite cookie are usually the simpler and safer default. Logout and revocation are immediate because the server deletes the session, and the browser never exposes the credential to script. JWTs suit stateless verification across many services or third-party APIs, but revocation needs a denylist or short lifetimes with refresh tokens, and storing a JWT in localStorage exposes it to any script running on the page. Pick based on who verifies the credential and how fast revocation must be."
    signal_source: author
    follow_ups:
      - "How do you protect a cookie-based app against CSRF?"
      - "What does rotating a refresh token protect against?"
  - question: "A user reports that changing an order's ID in the URL shows another customer's order. What is this, and how do you fix it?"
    level: intermediate
    answer: "This is an insecure direct object reference, a broken access control issue (in OWASP Top 10 it is part of Broken Access Control, the highest-ranked category in the 2021 list). The fix is to check ownership on every read and write: load the order with a condition on the authenticated user's tenant or ID, for example WHERE id = $1 AND customer_id = $2, and return 404 when no row matches so the existence of other orders is not revealed. Tests should cover another user's ID, an unauthenticated request, and an admin role explicitly."
    signal_source: author
    follow_ups:
      - "Why return 404 rather than 403 in this case?"
      - "How do you test authorisation systematically?"
references:
  - title: "HTTP State Management Mechanism (cookies)"
    source: IETF
    url: https://www.rfc-editor.org/rfc/rfc6265
    type: rfc
    difficulty: advanced
    why: "The cookie rules behind HttpOnly, Secure and SameSite."
  - title: "RFC 7519: JSON Web Token (JWT)"
    source: IETF
    url: https://www.rfc-editor.org/rfc/rfc7519
    type: rfc
    difficulty: advanced
    why: "The token format and the claims (exp, iat, sub) used in the lesson."
  - title: "RFC 6749: The OAuth 2.0 Authorization Framework"
    source: IETF
    url: https://www.rfc-editor.org/rfc/rfc6749
    type: rfc
    difficulty: advanced
    why: "The delegation flows and roles of the OAuth 2.0 specification."
  - title: "RFC 9700: Best Current Practice for OAuth 2.0 Security"
    source: IETF
    url: https://www.rfc-editor.org/rfc/rfc9700
    type: rfc
    difficulty: advanced
    why: "Current security guidance for OAuth clients, including PKCE and redirect rules."
  - title: "RFC 7636: Proof Key for Code Exchange (PKCE)"
    source: IETF
    url: https://www.rfc-editor.org/rfc/rfc7636
    type: rfc
    difficulty: intermediate
    why: "The mechanism that binds an authorisation code to the client that requested it."
  - title: "OpenID Connect Core 1.0"
    source: OpenID Foundation
    url: https://openid.net/specs/openid-connect-core-1_0.html
    type: spec
    difficulty: advanced
    why: "The identity layer on OAuth 2.0: ID tokens and their validation rules."
  - title: "OWASP Top Ten"
    source: OWASP
    url: https://owasp.org/www-project-top-ten/
    type: official-docs
    difficulty: beginner
    why: "The most critical web application risks, including broken access control."
  - title: "Password Storage Cheat Sheet"
    source: OWASP
    url: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
    type: official-docs
    difficulty: intermediate
    why: "Current guidance on hash functions, salts and work factors for passwords."
  - title: "Node.js crypto module"
    source: Node.js
    url: https://nodejs.org/api/crypto.html
    type: official-docs
    difficulty: intermediate
    why: "The scrypt, HMAC and timing-safe comparison functions used in the code."
---

## What is it

Authentication answers the question "who is making this request?" Authorisation answers "is this identity allowed to do this action to this resource?" Most security incidents in web applications happen in the second question, not the first: a logged-in user reads another user's data because the server checked that they were logged in, but not that the data was theirs.

This lesson covers how identity is proven (passwords and their storage), how the server remembers it between requests (sessions and signed tokens), how third-party sign-in works (OAuth 2.0 and OpenID Connect), and where the authorisation checks must live.

## Why does it exist

HTTP is stateless: each request carries no memory of the previous one. The server needs a credential that the client presents on every request, and it needs that credential to be hard to forge, hard to steal, and easy to revoke. Passwords are the oldest credential, and they are also the one most often leaked, reused and stored badly. Standards such as OAuth 2.0 exist so that a user can let one application act for them at another without giving that application their password.

## Prerequisites

- You should know what a cookie is and how the browser sends it ([RFC 6265](https://www.rfc-editor.org/rfc/rfc6265)).
- You should know HTTPS and what TLS protects, from [Lesson L001](/learn/networking-browser/from-url-to-rendered-page).
- Basic familiarity with hashing and public and private keys is helpful.

## How it works internally

**Password storage.** The server never stores a password. It stores a hash produced by a function that is deliberately slow and memory-hard, such as scrypt, bcrypt or Argon2. Each password gets a random salt, so two users with the same password have different hashes. Verification recomputes the hash with the stored salt and compares the results in constant time. The [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) gives current parameter guidance.

**Sessions.** After a successful login, the server creates a random session identifier, stores the session data on the server (in memory, a database or Redis), and sends the identifier to the browser in a cookie. On each request, the server looks up the identifier. Logout deletes the session, so the credential stops working immediately.

**Signed tokens.** A JSON Web Token ([RFC 7519](https://www.rfc-editor.org/rfc/rfc7519)) carries its claims inside the token and a signature over them. Any service with the key can verify the signature without a database lookup. The token is signed, not encrypted: its payload is readable by anyone who holds it. The signature proves the server issued it and that it was not modified.

The verifier must control the algorithm. A common class of bug accepts whatever algorithm the token header names, including `none`, which means no signature. The code in `src/lib/auth.ts` fixes HS256 and rejects anything else.

**Token lifetimes and refresh.** Access tokens are short-lived, often minutes. A refresh token, stored more securely and used only at the authorisation server, obtains new access tokens. Rotating the refresh token on each use lets the server detect a stolen token: reuse of an old one revokes the whole family.

**OAuth 2.0.** OAuth is a delegation protocol. The user is redirected to an authorisation server, approves a scope, and the client receives an authorisation code. The client exchanges the code for tokens over a back channel. [RFC 6749](https://www.rfc-editor.org/rfc/rfc6749) defines the flows. Current guidance, collected in [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700), requires PKCE for all clients ([RFC 7636](https://www.rfc-editor.org/rfc/rfc7636)): the client sends a hash of a random secret with the authorisation request and the secret itself with the token request, so an intercepted code is useless alone.

**OpenID Connect.** OIDC adds an identity layer on top of OAuth 2.0. The ID token proves who the user is; the access token authorises API calls. The [OpenID Connect Core specification](https://openid.net/specs/openid-connect-core-1_0.html) defines the claims and validation rules.

**Authorisation.** Role-based access control (RBAC) grants permissions to roles and assigns roles to users. Attribute-based access control (ABAC) decides from attributes of the user, resource and context, such as "the order's region matches the user's region". Either model is enforced in code that runs where the resource is accessed.

## Step-by-step execution flow

A user signs in with a password on a web app that uses sessions.

1. The browser posts the username and password over HTTPS.
2. The server loads the user record and runs `verifyPassword` against the stored hash. A failure returns the same error whether the user or the password is wrong, and the attempt is rate-limited.
3. On success, the server creates a session with a random 256-bit identifier, stores it with the user ID and an expiry, and sets the cookie with `HttpOnly`, `Secure` and `SameSite=Lax`.
4. A later request sends the cookie. The server looks up the session, checks the expiry, loads the user, and runs the authorisation check for the requested resource.
5. Logout deletes the session server-side and clears the cookie.

For a token-based API, step 3 issues a signed access token instead, and step 4 verifies the signature and expiry locally.

## Architecture

```mermaid
sequenceDiagram
  participant U as User agent
  participant A as App server
  participant D as Session store
  U->>A: POST /login (credentials over TLS)
  A->>A: verifyPassword(scrypt)
  A->>D: create session (random ID, user, expiry)
  A-->>U: Set-Cookie: sid=...; HttpOnly; Secure; SameSite=Lax
  U->>A: GET /orders/42 (Cookie: sid)
  A->>D: lookup sid
  D-->>A: session (user 7)
  A->>A: authorise: order 42 belongs to user 7?
  A-->>U: 200 or 404
```

The authorisation check is the last box in the server's path. Authentication alone does not decide the response.

## Real-world analogy

A hotel. Checking in with a passport is authentication: the desk confirms who you are and gives you a key card. The key card opens your room, the gym and the pool, but not the staff office. Authorisation is the lock on each door. A key card that opens every door is a broken access control bug, even though the card itself was genuine. A signed token is a key card that carries its own expiry date printed on it; a session is a key card that the desk can cancel at any moment.

## Practical example

The auth module in this project provides password hashing and HS256 signed tokens with strict verification. The example shows the calls a login route would make.

```ts
import { hashPassword, verifyPassword, signToken, verifyToken } from '@/lib/auth';

// At registration:
const stored = hashPassword(password);      // save this string; never save the password

// At login:
if (!verifyPassword(password, user.passwordHash)) return unauthorised(); // same response for unknown users
const token = signToken(user.id, process.env.TOKEN_SECRET!, 15 * 60);    // 15 minutes

// On each request:
const claims = verifyToken(bearer, process.env.TOKEN_SECRET!);
if (!claims) return unauthorised();
```

In production, the secret comes from a secrets manager, is at least 32 random bytes, and is rotated on a schedule with a key identifier in the header so old tokens remain valid during the rotation window.

## Production-level code examples

An ownership check that cannot be bypassed by changing an identifier:

```ts
// The query carries the caller's identity. A wrong or foreign ID returns no row.
export async function getOrderForUser(db: Db, orderId: string, userId: string) {
  const row = await db.one(
    'SELECT id, total_cents, status FROM orders WHERE id = $1 AND customer_id = $2',
    [orderId, userId],
  );
  return row ?? null; // the caller maps null to 404, which avoids confirming the order exists
}
```

Authorisation written into the query is harder to forget than a separate `if` in a handler, because the handler cannot read the row without the check.

## Trade-offs

- **Sessions versus tokens.** Sessions revoke instantly and keep the credential away from scripts, at the cost of a shared store. Tokens verify without a lookup and suit many services, at the cost of revocation latency.
- **Short access tokens versus refresh complexity.** Short lifetimes limit damage from theft but require a refresh flow and its own protections.
- **Rich claims versus fresh checks.** Putting roles in a token avoids a database read, but a demoted admin keeps the role until expiry. Check sensitive actions against the database.
- **Password policy versus MFA.** Length and breach-list checks help more than composition rules. Multi-factor authentication stops most credential-stuffing attacks that get through.

## Performance implications

- scrypt and bcrypt are deliberately expensive. Login throughput per CPU core is low by design. Protect the login endpoint with rate limits and consider a separate worker pool for hashing.
- Session lookups add a round trip to Redis or the database on every request. A local cache with a short TTL reduces the load, but it delays revocation by that TTL.
- Token verification is cheap (one HMAC), but verifying asymmetric signatures (RS256 or ES256) costs more CPU per request than HS256.

## Security considerations

- Use `HttpOnly` cookies for session identifiers so scripts cannot read them. Use `Secure` so they travel only over HTTPS, and `SameSite` to reduce cross-site request forgery.
- Protect cookie-authenticated state-changing requests against CSRF with `SameSite` cookies plus a token or origin check.
- Store tokens in memory or in an HttpOnly cookie in browsers. Storing them in `localStorage` gives any injected script the credential.
- Return the same response and similar timing for unknown users and wrong passwords. Hash a dummy password when the user does not exist.
- Apply rate limits per account and per IP to login, password reset and token refresh.
- Never log passwords, tokens or session identifiers.
- Check the [OWASP Top 10](https://owasp.org/www-project-top-ten/). Broken access control was ranked first in the 2021 edition.

## Scalability considerations

- Session stores must be shared across instances. Redis or a database table with an index on the session identifier works well.
- Stateless tokens scale horizontally without a shared store, but the key-distribution problem appears: every verifier needs the current key, and rotation needs a plan.
- Asymmetric signing lets many services verify with a public key, while only the issuer holds the private key.

## Common mistakes

- **Trusting the client's claim of identity.** A user ID sent in the request body can be changed. Take the identity from the verified session or token.
- **Checking authorisation in the UI only.** Hidden buttons are not access control.
- **Accepting any JWT algorithm.** Fix the algorithm on the verifier.
- **Long-lived access tokens with no revocation.** A leaked token works until it expires.
- **Fast hashes for passwords.** SHA-256 and MD5 are wrong for this purpose.
- **Revealing whether an account exists.** Different error messages for unknown users enable enumeration.

## Edge cases and failure scenarios

- **Clock skew.** A verifier whose clock is ahead rejects a token as expired. Allow a small leeway, such as 30 seconds, and keep clocks synchronised.
- **Refresh token reuse.** A stolen refresh token used after the legitimate client rotated it. The server should revoke the whole token family and force a new sign-in.
- **Key rotation.** Verifiers that receive a token signed with a key they do not know must reject it, and the issuer must publish the new key before using it.
- **Session fixation.** An attacker sets a known session identifier before login. Issue a new identifier on every login.
- **Logout does not end a JWT session.** Unless you keep a denylist, a token remains valid until it expires. Keep access tokens short for this reason.

## Debugging and troubleshooting

1. **Decode, do not trust.** Decoding a token shows its claims; it does not prove anything. Check `iss`, `aud`, `exp` and `iat` in the decoded payload to see why verification fails.
2. **Compare clocks.** A sudden burst of "token expired" errors often means a server clock moved.
3. **Reproduce with two accounts.** For an authorisation bug, log in as user A and request user B's resource IDs. A 200 response is a finding.
4. **Check the cookie flags.** In the browser's developer tools, confirm `HttpOnly`, `Secure` and `SameSite` are set on the session cookie.
5. **Audit denials.** Log authorisation failures with the user, resource and reason, but without the credential. A spike of denials can reveal an attack or a broken client.

## Best practices

- Hash passwords with scrypt, bcrypt or Argon2, with per-password salts and current parameters.
- Issue new session identifiers on login and privilege change.
- Fix the token algorithm and validate `iss`, `aud`, `exp` and `nbf`.
- Check authorisation at the resource, on every request, with the owner or tenant in the query.
- Use PKCE for every OAuth client, including single-page and mobile apps.
- Rate-limit authentication endpoints, and require MFA for administrators.
- Keep secrets in a secrets manager and rotate them.

## Frequently asked questions

**Is a JWT encrypted?** Not by default. A signed JWT is readable. Use JWE only if the payload must be secret from the holder.

**Should I roll my own auth?** For most products, no. Use a maintained identity provider or library. Understand the primitives in this lesson so that you can review and configure the one you use.

**Is HTTPS enough?** It protects data in transit. It does not stop broken authorisation, stored secrets in logs, or weak passwords.

**What does `HttpOnly` protect against?** It stops JavaScript from reading the cookie. It does not stop the browser from sending it, so CSRF still needs its own defence.

## Interview questions

**Q: What is the difference between authentication and authorisation, and where should each check run?**
Authentication establishes identity and runs when a session or token is created and checked. Authorisation decides whether that identity may act on a particular resource, and it must run where the resource is accessed. A hidden button is a usability choice; the server must check again.

**Q: Session cookies or JWTs for a web app?**
For a first-party web app, server-side sessions in an HttpOnly, Secure, SameSite cookie are simpler and revoke immediately. JWTs suit stateless verification across services but need short lifetimes and a denylist for revocation. Storing a JWT in `localStorage` exposes it to any script on the page.

**Q: A user changes an order ID in the URL and sees another customer's order. What is it?**
Broken access control, often called an insecure direct object reference. Fix it by including ownership in every query, return 404 for rows the caller does not own, and test with another user's identifiers.

## Practical assignment

1. Run `npx vitest run tests/auth.test.ts`. Add a test that a token with a valid signature but `exp` in the past is rejected, and one with `iat` in the future that you decide how to handle.
2. Write a route handler for `GET /orders/:id` with an in-memory store. Write three tests: the owner gets 200, another user gets 404, and an unauthenticated request gets 401.
3. Time `verifyPassword` for a correct and an incorrect password. Explain why the times should be similar, and check whether they are.
4. Read the OWASP Password Storage Cheat Sheet and list the parameters it recommends for scrypt. Compare them with the values in `src/lib/auth.ts`.

## Revision notes

- Authentication proves identity; authorisation decides access at the resource.
- Passwords: salted, slow, memory-hard hashes (scrypt, bcrypt, Argon2). Never fast hashes.
- Sessions: server-side state behind an HttpOnly, Secure, SameSite cookie. Logout deletes the session.
- JWTs: signed, not encrypted. Fix the algorithm. Check `exp`, `iss` and `aud`. Revocation needs short lifetimes or a denylist.
- OAuth 2.0 delegates access; OIDC adds identity. Use PKCE everywhere.
- Broken access control is the top OWASP risk. Put ownership in the query.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
