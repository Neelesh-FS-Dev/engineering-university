---
id: S166
title: "A customer's chargeback arrives four months after the order was archived, and nobody can find the order to respond"
difficulty: intermediate
module: microservices-events
scale_assumptions: "Hypothetical: orders are archived to cold storage after 90 days; the payment provider accepts disputes for up to 120 days; the dispute process reads only the live database. Numbers are for this exercise."
status: drafted
---

## Problem

A dispute arrives for an archived order. The webhook handler looks up the order in the live database, finds nothing, and marks the dispute as unprocessable. The response deadline passes and the business loses the dispute by default.

## Constraints

- Disputes must be answerable for as long as the provider allows.
- Archived data must stay retrievable and consistent with the live record.
- Retention rules must still be respected.

## Naive approach

Keep all orders in the live database forever.

## Why it fails

Live storage grows and slows everything, and the archive is still needed for disputes. The problem is the lookup path, not the storage tier.

## Possible solutions

1. **Retrieval path for archived orders** that the dispute process uses, reading the archive by the provider's payment reference.
2. **Index the archive by payment reference** so lookups are fast enough for a dispute window.
3. **Evidence bundle created at dispute time**, copying the order's details into the dispute record, so the response is not blocked by archive retrieval.
4. **Deadline tracking** that alerts the team before the response date.

Use options 1 and 4 for the process and option 3 to protect the response. Option 2 supports option 1.

## Recommended architecture

- Archive indexed by payment reference and order ID.
- Dispute handler checks live, then archive, and records where it found the order.
- Dispute records include the response deadline and an alert schedule.

## Execution flow

1. The dispute webhook arrives; the handler finds the order in the archive by payment reference.
2. It creates the evidence bundle and opens a task with the deadline.
3. The team submits the response with the bundle before the deadline.

## Trade-offs

- Archive lookups are slower and may need a retrieval request; plan for the time they take.
- Copying evidence duplicates some data; keep it within retention rules.

## Edge cases

- **Orders with several payments** need the disputed payment identified precisely.
- **Archives that cannot be read** must alert the team, not drop the dispute.

## Failure recovery

- Disputes that are unprocessable are reported as a queue with their deadlines visible.

## Testing strategy

- Create an archived order; send a dispute webhook; assert the handler finds it and creates the bundle.
- Assert an alert fires at a fixed interval before the response deadline.

## Interview cross-questions

1. Why is archiving alone a problem? (Answer: the processes that need old data must still be able to reach it.)
2. Why create an evidence bundle early? (Answer: it removes a slow retrieval from the response path.)
3. What must a dispute record carry? (Answer: the deadline and where the evidence came from.)
