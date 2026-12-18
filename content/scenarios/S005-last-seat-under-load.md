---
id: S005
title: "The last seat in a sold-out event is sold to two buyers"
difficulty: advanced
module: ticket-booking-capstone
scale_assumptions: "Hypothetical: a 20,000-seat venue opens sales to 200,000 buyers within one minute; the last 50 seats attract most of the contention; holds last two minutes. Numbers are for this exercise."
status: drafted
---

## Problem

Two buyers both see seat 1204 as free, both pay, and both receive a confirmation. The venue has one seat and two paying customers. The team must fix the booking path and handle the two customers.

## Constraints

- Exactly one buyer may hold or buy a seat at a time.
- A buyer must learn immediately if the seat is taken, not after payment.
- Payment and seat ownership must be reconciled if they disagree.

## Naive approach

Read the seat's status, check it is free in application code, then update it to held and record the hold.

## Why it fails

- The read and the write are separate statements. Two requests can both read `free` before either writes.
- The payment step runs after a successful-looking hold, so the conflict is discovered after money has moved.

## Possible solutions

1. **Conditional update.** One `UPDATE ... WHERE status = 'free' OR (status = 'held' AND hold_until < now())` decides ownership atomically. This is the design in [Lesson L014](/learn/ticket-booking-capstone/concurrent-ticket-booking), tested with 200 concurrent holds giving one winner.
2. **Unique constraint on bookings.** Add a unique constraint on the seat in the bookings table as a last line of defence.
3. **Queue per event.** Serialise holds through a queue for a hot event. Fairer, but more moving parts.

Use option 1 and option 2 together. Option 3 is worth considering only if fairness requirements demand it.

## Recommended architecture

- Hold: conditional update, returns the seat only to the winner, otherwise `409`.
- Confirm: conditional update checking owner and expiry, then insert the booking.
- Payment uses an idempotency key, and a reconciliation job compares paid intents with bookings.

## Execution flow

1. 200 buyers request seat 1204. One hold succeeds; the rest get `409` immediately and see the next free seat.
2. The winner pays. The confirm step checks the hold has not expired and sells the seat.
3. A buyer whose hold expired during payment has the payment refunded by the reconciliation job, and is shown the state.

## Trade-offs

- Short holds protect inventory but can expire during payment. Measure payment latency before choosing the length.
- A waiting room smooths the spike but adds a queue to operate.

## Edge cases

- **Payment succeeded but the confirm failed.** The reconciliation job finds a paid intent without a booking and refunds it, or completes the booking if the seat is still held by that buyer.
- **Duplicate confirm request.** The second returns the existing booking through the idempotency key.
- **Hold for a seat that was already sold.** The conditional update returns no row, so the hold is refused.

## Failure recovery

- If the reconciliation job fails, paid intents accumulate. Alert on their age, and keep the job idempotent so it can be rerun.
- Customers affected by the double sale are offered the next best seat or a refund, with the decision logged.

## Testing strategy

- Race 200 concurrent holds on one seat against a real database and assert one winner.
- Run the reconciliation job twice and assert no double refund.
- Simulate a crash between payment and confirm and assert the reconciliation outcome.

## Interview cross-questions

1. Why not use a Redis lock for the seat? (Answer: the lock and the booking are separate writes; a lock can expire or fail over, so the ownership rule must live with the data.)
2. Why is a check-then-write unsafe even inside one service? (Answer: two requests interleave between the read and the write.)
3. How do you explain a double sale to a customer? (Answer: state what happened, the remedy offered, and the process that prevents recurrence, without blaming the customer.)
