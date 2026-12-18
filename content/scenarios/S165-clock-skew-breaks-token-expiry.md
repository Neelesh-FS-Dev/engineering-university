---
id: S165
title: "Some users are logged out immediately after sign-in because one server's clock is four minutes ahead"
difficulty: intermediate
module: auth-security
scale_assumptions: "Hypothetical: three API servers; tokens carry issued-at and expiry times set by the issuing server; one server's clock is four minutes fast; access tokens last 15 minutes. Numbers are for this exercise."
status: drafted
---

## Problem

Users who are routed to the fast server see their new tokens as not yet valid, or as expired on the slow server. The login succeeds and the next request fails with an authentication error.

## Constraints

- Token validity checks must be consistent across servers.
- Small clock differences must be tolerated.
- The clocks themselves must be corrected.

## Naive approach

Remove the expiry checks.

## Why it fails

Expiry is the protection that limits stolen tokens. Removing it trades a small usability problem for a large security one.

## Possible solutions

1. **Synchronise clocks** on all servers with a time service, and alert when the offset exceeds a small threshold.
2. **Allow a small leeway** in validity checks, such as 30 seconds, for both not-before and expiry.
3. **Use the issuer's clock** for token times, and compare against the verifier's clock only with the leeway.

Use option 1 as the fix and option 2 as a bounded tolerance. Option 3 describes where time is trusted.

## Recommended architecture

- Time synchronisation on every host, monitored.
- Verifiers apply a leeway no larger than needed for normal drift.
- Token issuance and checks log the times used, to diagnose future skew.

## Execution flow

1. A server with a skewed clock issues a token; the verifier on another server accepts it within the leeway.
2. The monitor sees the offset and alerts; the clock is corrected.
3. After correction, the leeway is still there for normal drift.

## Trade-offs

- A larger leeway extends the usable life of an expired token slightly.
- Time sync depends on network time sources; monitor those too.

## Edge cases

- **Containers** share the host's clock; check the host, not only the container.
- **Virtual machines** resuming from suspension can jump in time; sync after resume.

## Failure recovery

- If a server's clock jumps, remove it from rotation until its offset is corrected.

## Testing strategy

- Issue tokens with a server time four minutes ahead; assert verifiers with the leeway reject them, and that the monitor alerts.
- Assert a token valid by 20 seconds of drift is accepted.

## Interview cross-questions

1. Why do clocks matter for tokens? (Answer: expiry is a time comparison, so every verifier must agree on the time.)
2. Why keep a leeway? (Answer: small drift is normal, and rejecting every such token causes failures without security gain.)
3. What must be monitored? (Answer: each host's clock offset from the time source.)
