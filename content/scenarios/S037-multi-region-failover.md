---
id: S037
title: "The primary region fails and the booking site must keep taking orders in another region"
difficulty: advanced
module: system-design
scale_assumptions: "Hypothetical: two regions 60 ms apart; the database primary is in region A with an asynchronous replica in region B; the recovery target is 5 minutes and data loss up to 30 seconds is acceptable for non-payment data. Numbers are for this exercise."
status: drafted
---

## Problem

Region A becomes unavailable. The site must accept orders in region B. The team must decide what to promise, how to promote the replica safely, and how to avoid two regions accepting writes that conflict.

## Constraints

- Payments must never be double-charged or lost silently.
- Failover must take no more than five minutes.
- Data written in A but not yet replicated must be recoverable or reconciled.

## Naive approach

Point DNS at region B and promote the replica when A stops responding.

## Why it fails

Promoting the replica while A is still alive creates two primaries (split brain). Asynchronous replication means recent writes may be missing in B. Without fencing, A may come back and accept writes that conflict.

## Possible solutions

1. **Explicit, fenced promotion.** Confirm A is down or isolated, fence A (revoke its write credentials and block its connections), then promote B. The runbook specifies who decides.
2. **Reconcile lost writes.** Keep A's write-ahead log and any outbox events; after recovery, compare and replay what B lacks, with payment events checked against the provider.
3. **Stateless regional services** with a global load balancer, so traffic moves without a deploy.

Use all three. Promotion without fencing is the classic mistake; the runbook must make it explicit.

## Recommended architecture

- Payments are reconciled with the provider by idempotency key, so the database gap does not decide money.
- Orders carry an idempotency key from the client, so a retry in B does not duplicate an order written in A.
- Health checks drive traffic; promotion is a human decision with an automated fence.

## Execution flow

1. Alerts show region A unreachable from several vantage points for three minutes.
2. The on-call lead confirms and runs the fence step, then promotes B.
3. The global balancer moves traffic to B; clients retry failed requests with their keys.
4. Reconciliation after A returns replays missing events and compares payments.

## Trade-offs

- Synchronous replication avoids data loss but adds latency to every write across 60 ms of distance.
- Automated failover is faster but risks split brain on a network partition.

## Edge cases

- **A partitioned, not dead, region A** still accepts writes from some clients. Fencing must cut its access to storage, not only its traffic.
- **Clients with stale DNS.** Keep TTLs short and keep the old region answering with a redirect for a period.

## Failure recovery

- Failback is a planned operation: resynchronise A from B, verify, then move traffic back in a window.

## Testing strategy

- Game day: fail region A in staging and measure time to first successful order in B.
- Verify fencing: a write from A after promotion must be refused.

## Interview cross-questions

1. What is split brain? (Answer: two nodes both believe they are the primary and accept conflicting writes.)
2. Why is fencing needed? (Answer: a node that was thought dead may still act; it must be unable to write.)
3. What do you promise customers during failover? (Answer: which data may be delayed, which is protected by idempotency and provider reconciliation, and the expected time to recovery.)
