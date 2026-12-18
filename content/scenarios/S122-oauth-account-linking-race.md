---
id: S122
title: "A user who signs up with email and then with Google gets two accounts, one with an empty profile"
difficulty: advanced
module: auth-security
scale_assumptions: "Hypothetical: sign-in with email and password, or with a provider; the provider's email is verified; about 2 percent of users have an account under both methods. Numbers are for this exercise."
status: drafted
---

## Problem

A user registers by email, then later signs in with Google using the same address. The app creates a second account because the lookup for the provider path does not match the existing account. Data is split across two accounts.

## Constraints

- One person must map to one account unless the user chooses otherwise.
- Linking must require proof that the user controls both identities.
- Two simultaneous sign-ins must not create two accounts.

## Naive approach

Create a new account whenever the provider identity is unknown.

## Why it fails

The provider identity is new, so the code creates an account, ignoring the existing one with the same email. Two sign-in paths then diverge.

## Possible solutions

1. **Link by verified email only.** When the provider asserts a verified email that matches an existing account, link them, after checking that the email is verified by the provider.
2. **Require sign-in to link.** If the existing account was created with an unverified email or a different method, ask the user to sign in with the existing method and confirm the link.
3. **Unique constraints** on the normalised email and on each provider identity, so concurrent creates cannot make two accounts ([Scenario S128](/scenarios/S128)).

Use options 1 and 3 with option 2 for unverified emails. Never link on an unverified claim.

## Recommended architecture

- Account table with a unique normalised email and a separate table of linked identities.
- Sign-in path: look up the provider identity, then the verified email, then create.
- Link requires the email to be verified by the provider and the existing account's email to be verified.

## Execution flow

1. Google sign-in returns a verified email matching an existing account; the identity is linked to that account.
2. Two concurrent sign-ins with the same identity: the unique constraint lets one insert win, and the other reads the winner.
3. An unverified email from another provider prompts a confirmation step instead of linking.

## Trade-offs

- Auto-linking speeds sign-in but depends on provider verification being correct for every provider.
- Confirmation steps add friction.

## Edge cases

- **Email changed** at the provider after linking; the identity keeps the account, and the email is updated only on verification.
- **Account takeover risk** if an attacker creates an account with someone else's email and no verification; never link on unverified email.

## Failure recovery

- A wrong link is split by an admin tool that moves identities with an audit record.

## Testing strategy

- Sign up by email, then sign in with a verified provider email; assert one account.
- Two concurrent first sign-ins with one identity; assert one account.
- An unverified email does not link.

## Interview cross-questions

1. Why link only verified emails? (Answer: an unverified email can belong to someone else, and linking would hand over the account.)
2. What do unique constraints add? (Answer: they make concurrent creates safe without a check-then-insert race.)
3. Why keep identities in a separate table? (Answer: one account can have several sign-in methods.)
