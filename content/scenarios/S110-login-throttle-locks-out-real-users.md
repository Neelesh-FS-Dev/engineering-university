---
id: S110
title: "An attacker locks out 40,000 real customers by failing logins against their accounts"
difficulty: advanced
module: auth-security
scale_assumptions: "Hypothetical: a login endpoint that locks an account for 30 minutes after five failed attempts; an attacker tries leaked username lists from a shared IP pool; a fixed lock is applied per account. Numbers are for this exercise. Describes a defensive design review."
status: drafted
---

## Problem

Failed logins from many addresses lock accounts for thirty minutes each. Customers cannot sign in during the attack, and support is flooded. The attacker does not need the password to cause the harm.

## Constraints

- Real customers must still be able to sign in during an attack.
- Brute force against one account must still be slowed.
- The protection must not reveal which accounts exist.

## Naive approach

Lock the account after five failures.

## Why it fails

The lock is a denial of service against the account owner. Anyone who knows an email address can trigger it, so the control becomes the attack.

## Possible solutions

1. **Throttle by source and by account together**, with progressive delays rather than a hard lock. The [OWASP authentication guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) recommends limiting attempts without making accounts unusable for their owners.
2. **Require a second factor or a device check** after suspicious failures, instead of locking, so the owner can still sign in with the factor.
3. **Rate limit per IP and per account** at the edge, with generous per-IP limits for shared addresses ([Scenario S073](/scenarios/S073)).
4. **Uniform responses** for existing and unknown accounts, so the attacker cannot tell which ones to target.

Use options 1, 3 and 4 as the core. Option 2 adds protection where the account has a second factor.

## Recommended architecture

- Failure counters per account with progressive delay, not a permanent lock.
- Edge rate limit on the login endpoint.
- Alerts on spikes of failures across many accounts.

## Execution flow

1. The attacker tries many accounts from a pool of addresses; the edge limits the pool.
2. For targeted accounts, the delay grows, so a real owner who mistypes waits briefly and can still sign in.
3. The owner with a second factor can sign in during the attack.

## Trade-offs

- Progressive delays slow an attacker who is patient; a second factor is the stronger control.
- Uniform responses need the same timing for both cases, which needs care.

## Edge cases

- **Password reset** must not be a way around the throttle or a way to lock accounts.
- **Shared corporate addresses** should not be locked out by one user's mistakes.

## Failure recovery

- During a sustained attack, a temporary rule adds stricter edge limits and a challenge for new sessions, which is lifted afterwards.

## Testing strategy

- Simulate many failures against one account; assert the delay grows and the owner's correct password still works after the delay.
- Assert the login response and timing are the same for existing and unknown accounts.

## Interview cross-questions

1. Why is a hard lock a risk? (Answer: anyone can trigger it, so an attacker can lock out real users.)
2. What does a progressive delay do? (Answer: it makes guessing slow while leaving a legitimate sign-in possible.)
3. Why keep responses uniform? (Answer: otherwise the attacker learns which accounts exist.)
