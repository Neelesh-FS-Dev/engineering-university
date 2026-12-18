---
id: S047
title: "Moving from MD5 password hashes to scrypt without forcing every user to reset"
difficulty: intermediate
module: auth-security
scale_assumptions: "Hypothetical: 3 million accounts with MD5 password hashes; logins at about 400 per minute at peak; the team wants all accounts on scrypt within 90 days. Numbers are for this exercise."
status: drafted
---

## Problem

Old accounts store unsalted MD5 hashes. The team must move them to scrypt. Forcing a reset for 3 million users would lose many of them, but the old hashes are weak enough to be a real risk.

## Constraints

- Users must be able to log in throughout the migration.
- The plaintext password is only available at login, so migration happens then.
- Accounts that never log in must still be protected.

## Naive approach

Hash all existing MD5 values again with scrypt in a batch job.

## Why it fails

The job cannot compute scrypt of the password, because it does not have the password. Re-hashing the MD5 digest gives a value that cannot be matched against the next login without the same double step, and it keeps the weak hash inside.

## Possible solutions

1. **Upgrade on login.** When a user logs in, verify the old hash with the password in hand, then store a scrypt hash and drop the old one. Accounts migrate as they are used.
2. **Force reset for dormant accounts** after the migration window, with a clear message.
3. **Tighten the old hash** in the meantime by requiring a reset after suspicious activity.

Use option 1 with option 2 at the end. The principle matches the guidance in the [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

## Recommended architecture

- Stored format records the algorithm: `md5$...` and `scrypt$...`, as in `src/lib/auth.ts`.
- Login path: detect format, verify, and on success rewrite with scrypt in one update.
- A dashboard tracks the count of accounts still on the old format.

## Execution flow

1. A user logs in; the stored hash is MD5; the password verifies.
2. The server writes a scrypt hash for that user, then returns the session.
3. The next login uses scrypt only.

## Trade-offs

- Old hashes remain weak until each user logs in; attackers with a copy of the table have an advantage for dormant accounts.
- Forced resets at the end lose some users.

## Edge cases

- **Login during the upgrade write fails.** The user still logged in; the upgrade is retried on the next login.
- **Concurrent logins** from two devices both upgrade; the update is idempotent.

## Failure recovery

- If the scrypt parameters need raising later, the same on-login path applies, with a stored parameter version.

## Testing strategy

- Verify a legacy hash on login and assert the stored format becomes scrypt afterwards.
- Assert a wrong password does not upgrade or change the stored hash.
- Check that the scrypt cost parameters are tested with the constant-time comparison already in `tests/auth.test.ts`.

## Interview cross-questions

1. Why can't you migrate hashes in a batch? (Answer: converting a hash needs the plaintext, which exists only at login.)
2. Why store the algorithm with the hash? (Answer: it allows migrations and parameter changes without a flag day.)
3. What happens to dormant accounts? (Answer: they are forced to reset at the end of the window.)
