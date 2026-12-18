---
id: S128
title: "Two sign-up requests for the same email create two accounts because the uniqueness check ran before the insert"
difficulty: intermediate
module: transactions-locking
scale_assumptions: "Hypothetical: a sign-up form that checks whether the email exists, then inserts; users double-click or retry; about 0.3 percent of sign-ups produce duplicates. Numbers are for this exercise."
status: drafted
---

## Problem

Two requests check for the email at the same moment, both find nothing, and both insert. The result is two accounts with the same address, which breaks password reset and login lookups.

## Constraints

- One account per normalised email.
- The sign-up response must be clear when an email is taken.
- The check must not reveal account existence to attackers ([Scenario S110](/scenarios/S110)).

## Naive approach

Check for the email, then insert if none exists.

## Why it fails

Check-then-insert is a race. Both requests read before either writes.

## Possible solutions

1. **Unique constraint on the normalised email.** The database rejects the second insert, so only one account can exist. Normalisation (lowercase, trimmed) must be consistent in both the write and the constraint.
2. **Handle the constraint violation** by returning the same generic response the check would return, so the user is told to sign in or reset their password.
3. **Idempotency key** for sign-up requests, so a double-click returns the same result ([Scenario S014](/scenarios/S014)).

Use all three. The constraint is the guarantee; the handled error keeps the response correct; the key removes the double request.

## Recommended architecture

- Unique index on `lower(trim(email))`.
- Insert and catch the unique violation; respond with a neutral message.
- Verification email sent only for the account that was created.

## Execution flow

1. Two requests arrive with the same email.
2. One insert succeeds; the other fails with a unique violation.
3. The failing request returns the neutral response; no second account is created.

## Trade-offs

- Relying on the error to detect existence needs care to avoid leaking information; the response must be the same for both outcomes.
- Normalisation rules for email are not identical across providers; pick one and document it.

## Edge cases

- **Plus addressing and dots** may or may not be the same address depending on the provider; do not normalise beyond what the product decides.
- **Soft-deleted accounts** still hold the email unless the constraint is partial; decide the rule.

## Failure recovery

- Existing duplicates are merged by an admin process with an audit record, after confirming ownership.

## Testing strategy

- Two concurrent sign-ups with the same email; assert one account and the same response shape for both requests.
- Assert the unique index exists with the same normalisation as the write path.

## Interview cross-questions

1. Why is a check before insert unsafe? (Answer: another transaction can insert between the check and the insert.)
2. Why must the responses match? (Answer: a different response reveals whether the account exists.)
3. What does normalisation have to match? (Answer: the value in the constraint and the value written, character for character.)
