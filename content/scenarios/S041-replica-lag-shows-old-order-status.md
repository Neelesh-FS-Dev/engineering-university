---
id: S041
title: "A customer sees Order placed right after paying because the read hit a lagging replica"
difficulty: intermediate
module: databases
scale_assumptions: "Hypothetical: one primary and two asynchronous read replicas; normal replication lag is 50 ms but reaches 3 seconds during batch imports; the order page reads from replicas. Numbers are for this exercise."
status: drafted
---

## Problem

A customer pays, is redirected to the order page, and sees the order as unpaid. Refreshing a few seconds later shows it paid. Support receives calls about payments that "did not go through".

## Constraints

- A customer must see their own writes immediately.
- Read scaling through replicas should continue for browsing and reporting.
- The fix must not route all reads to the primary.

## Naive approach

Send all order-page reads to a replica to relieve the primary.

## Why it fails

Replicas apply changes asynchronously. The read right after a write can land on a replica that has not applied it yet. This is read-your-writes violation, and replication lag makes it likely during imports.

## Possible solutions

1. **Read from the primary for the writer** within a short window after a write. The session records the time of the last write, and reads for that session go to the primary until the window passes.
2. **Track the write position.** Record the commit log position after a write and read from a replica only if it has applied that position.
3. **Read from the primary for money-related pages**, and replicas for browsing and reports.

Use option 2 where the database exposes positions, and option 1 as a simpler approach. Option 3 is a sensible default for a small team.

## Recommended architecture

- Order page for the paying customer reads the primary.
- Listing and reporting pages read replicas.
- Replication lag is monitored; reads fall back to the primary above a threshold.

## Execution flow

1. Payment confirmation commits the order as paid on the primary.
2. The redirect to the order page sets a short "recent write" marker on the session.
3. The order page reads the primary while the marker is active, and sees paid.

## Trade-offs

- Routing to the primary adds load; keep the window short, such as five seconds.
- Position-based routing needs the database and driver support.

## Edge cases

- **Another user** viewing the same order may still see the old status briefly; that is acceptable.
- **A replica that falls far behind** must be removed from the read pool.

## Failure recovery

- If replicas lag badly, route all reads to the primary temporarily and shed non-essential reads.

## Testing strategy

- Inject a 3-second delay on one replica; assert the post-payment read shows paid.
- Assert reports still read from replicas.

## Interview cross-questions

1. What is read-your-writes consistency? (Answer: after a write, the same user's reads reflect it.)
2. Why does replication lag happen? (Answer: replicas apply the log asynchronously, and bursts of writes delay them.)
3. What does a synchronous replica change? (Answer: commits wait for the replica, removing the gap at the cost of write latency.)
