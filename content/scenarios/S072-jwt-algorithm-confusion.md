---
id: S072
title: "A token library accepts a token signed with none, so forged tokens pass verification"
difficulty: advanced
module: auth-security
scale_assumptions: "Hypothetical: an API that accepts JWTs from a single identity provider; the verification code reads the algorithm from the token header; a penetration test found it accepted unsigned tokens. Numbers are for this exercise."
status: drafted
---

## Problem

The verification code reads the `alg` value from the token header and uses it to choose how to verify. A token with `alg: none` and no signature passes, so anyone can claim any identity.

## Constraints

- Only tokens signed by the trusted issuer must be accepted.
- Key rotation must keep working.
- The fix must be in the verifier, not in each caller.

## Naive approach

Decode the token and check its claims without verifying the signature, for speed.

## Why it fails

A decoded token is just text. Without verification, any claims can be written into it. Trusting the header's algorithm lets the attacker choose a weak or absent check.

## Possible solutions

1. **Fix the algorithm in configuration**, not in the token. The verifier accepts only the algorithm(s) it is configured with, and rejects `none`.
2. **Pin the key** or the key set from the trusted issuer's metadata endpoint, and reject tokens whose key ID is unknown.
3. **Check issuer, audience and expiry** after the signature, as the [OWASP JSON Web Token guidance](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html) describes.

Use all three. The configured algorithm closes the attack, and the issuer and audience checks stop tokens from other systems being accepted.

## Recommended architecture

- A verifier module with one function that accepts a token and returns verified claims or throws.
- Algorithm list fixed at startup; keys fetched from the issuer's JWKS with caching.
- The old decode-only helper removed, so no caller can use it.

## Execution flow

1. A request arrives with a token; the verifier checks that its algorithm is on the configured list.
2. It selects the key by ID from the issuer's key set and verifies the signature.
3. Issuer, audience and expiry are checked; the claims are returned to the caller.

## Trade-offs

- Key set caching must handle rotation: refresh on an unknown key ID, with a limit on refresh frequency.
- Removing the decode-only helper may break a debug script; replace it with the verifier.

## Edge cases

- **Symmetric and asymmetric algorithms** must not be mixed for the same key; a public key used as an HMAC secret is a known attack.
- **Expired tokens with clock skew**: allow a small leeway and no more.

## Failure recovery

- If the issuer's keys cannot be fetched, reject tokens rather than accept them unverified.

## Testing strategy

- Tokens with `alg: none`, an unexpected algorithm, a bad signature, an unknown key ID, and the wrong audience are each rejected.
- A test that a valid token from the issuer is accepted.

## Interview cross-questions

1. Why is the algorithm not read from the token? (Answer: the token is untrusted, so the verifier must decide the algorithm itself.)
2. What is an audience check for? (Answer: it stops a token issued for one service being accepted by another.)
3. Why refresh keys with a limit? (Answer: an attacker sending unknown key IDs must not cause a fetch on every request.)
