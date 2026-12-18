---
id: P03
title: "Concurrent ticket booking"
difficulty: advanced
modules: [ticket-booking-capstone, transactions-locking, indexing-query]
summary: "Sell 20,000 seats to 200,000 buyers in a minute with no double sales, expiring holds and idempotent payments."
status: drafted
---

## Problem

A venue opens sales for a popular event. Buyers pick seats, hold them while they pay, and receive confirmations. No seat may be sold twice, and abandoned holds must return to inventory.

## Requirements

- Hold a seat for two minutes; confirm only with the holder's identity before expiry.
- Exactly one booking per seat, enforced in the database.
- Retries of any request return the original outcome.
- Seat maps load in under 500 ms, even though they can be slightly stale.

## Architecture

The design follows [Lesson L014](/learn/ticket-booking-capstone/concurrent-ticket-booking). The database is the authority for ownership; the seat map comes from a cache with a short TTL; holds and confirmations carry idempotency keys; a release job tidies expired holds.

## Key decisions to record

- Why a conditional update instead of `SELECT ... FOR UPDATE` (see the trade-offs in the lesson).
- Hold length, and the measured payment latency that informs it.
- Whether a waiting room is needed for the opening minute.

## Milestones

1. Schema with a unique constraint on bookings and a status check on seats.
2. Hold and confirm endpoints with the conditional statements.
3. Idempotency keys stored with their response.
4. Race test with 200 concurrent buyers on one seat, then a full-venue simulation.

## Tests to write

- One winner for a contested seat (the race test already in the lesson).
- Confirm by a non-holder and after expiry are rejected.
- Duplicate confirm returns the same booking.
- Invariant check after the simulation: no seat has two bookings; every sold seat has one.

## Definition of done

The venue simulation finishes with the invariant holding, the p95 hold latency is recorded, and the release job can run twice without changing anything.

## Extensions

Seat-type pricing, group holds that succeed or fail together, and a resale market that transfers bookings.
