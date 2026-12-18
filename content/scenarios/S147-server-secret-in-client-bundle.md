---
id: S147
title: "A server API key ended up in the JavaScript bundle and is used by strangers within a day of release"
difficulty: intermediate
module: auth-security
scale_assumptions: "Hypothetical: a web app bundles its code for browsers; a build configuration exposed every environment variable with a public prefix, including one holding a paid API key. Numbers are for this exercise."
status: drafted
---

## Problem

A variable meant only for the server was given a prefix that the build tool inlines into client code. Anyone who loads the page can read the key from the bundle, and the key is used for paid calls.

## Constraints

- Secrets must never reach the browser.
- Client-side configuration must still work.
- The key must be revoked immediately.

## Naive approach

Obfuscate the bundle.

## Why it fails

Anything the browser runs can be read. Obfuscation slows reading but does not hide the value from a determined person, and it does nothing for the key being public.

## Possible solutions

1. **Keep secrets on the server.** The browser calls a server route, which adds the key to the outgoing request. The key never leaves the server.
2. **Restrict public variables** to values designed to be public, enforced by a build check that fails on any variable name containing secret-like terms.
3. **Restrict the key itself**: scope it to the minimum calls and set spending limits, so a leak is bounded.

Use option 1 for the design, option 2 to prevent recurrence, and option 3 to limit the damage of a leak.

## Recommended architecture

- Server routes hold all secret keys; the browser sees only their results.
- A build step scans the bundle for known secret patterns and fails the release.
- Keys are scoped and have spending alerts.

## Execution flow

1. The team revokes the exposed key and issues a new one stored only on the server.
2. The browser's calls go through a server route that adds the key.
3. The build scan fails any future bundle containing key-like strings.

## Trade-offs

- Server routes add a hop and need rate limits, since they are now the only way to use the key.
- Scanning can produce false positives; tune the patterns.

## Edge cases

- **Source maps** published with the bundle reveal the same values; do not publish them publicly, or scan them too.
- **Cached old bundles** may still contain the key; revocation handles them.

## Failure recovery

- Usage logs for the key since release show what was spent; the billing provider's dispute process is used for unauthorised charges.

## Testing strategy

- Build the app and assert no secret pattern appears in the output bundle.
- Call the server route without a session and assert it is refused.

## Interview cross-questions

1. Why isn't obfuscation a defence? (Answer: the browser must be able to run the code, so anyone can read it.)
2. What is the rule for public variables? (Answer: only values designed to be seen by every user may be exposed to the browser.)
3. What limits a leaked key's damage? (Answer: scope, spending limits, and fast revocation.)
