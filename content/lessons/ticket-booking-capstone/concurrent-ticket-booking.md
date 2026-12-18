---
id: L014
slug: concurrent-ticket-booking
module: ticket-booking-capstone
order: 1
day: 26
title: "Capstone: a concurrent ticket booking system"
summary: "Design and verify a seat-booking flow where thousands of buyers race for the same seats: time-limited holds, atomic claims, idempotent confirmation, a database guard against double sales, and the load and failure tests that prove it."
difficulty: advanced
prerequisites: [L008, L010, L012]
tags: [capstone, concurrency, transactions, locking, idempotency, holds, postgresql, system-design]
related: [L010, L011, L013]
status: drafted
quiz:
  - question: "200 buyers try to hold the same free seat at the same instant. Which statement lets exactly one of them win without a race?"
    options:
      - "SELECT the seat, check it in application code, then UPDATE it."
      - "A single UPDATE with the availability condition in its WHERE clause, so the check and the change happen in one statement."
      - "Store the seat status in a cookie."
      - "Retry the SELECT until the seat is free."
    answer: 1
    explanation: "The condition and the write must be one atomic statement. A separate read and write lets two buyers both see the seat as free."
  - question: "A buyer's hold expires after 2 minutes, and they press Pay after 3 minutes. What should the confirmation do?"
    options:
      - "Confirm the sale, because the buyer chose the seat."
      - "Reject it, because the hold is no longer valid and the seat may already belong to another buyer."
      - "Extend the hold silently and confirm."
      - "Confirm only if no one else has looked at the seat."
    answer: 1
    explanation: "The confirm step must check the hold owner and expiry in the same statement that sells the seat. An expired hold means the seat may be taken, so the request is rejected and the buyer is told to choose again."
  - question: "Why is a unique constraint on bookings(seat_id) useful when the application already checks availability?"
    options:
      - "It makes queries faster."
      - "It is a last line of defence: even a buggy code path cannot record two bookings for one seat."
      - "It replaces the hold."
      - "It stops the seat from being shown on the page."
    answer: 1
    explanation: "Application checks can have bugs or race with new code paths. A constraint in the database holds regardless of how the write arrives."
interview:
  - question: "Design the seat selection flow for a concert ticket sale that opens to 100,000 buyers at once."
    level: advanced
    answer: "Separate browsing from holding. Browsing can use a cache with short TTLs and tolerate staleness; the UI shows a seat as available only as a hint. A hold is a single conditional write on the seat row, with an owner and an expiry, and it succeeds for exactly one buyer. Confirmation is a second conditional write that checks the owner and the expiry, then records the booking under a unique constraint. A queue or waiting room in front of the hold endpoint smooths the spike and protects the database. Payment runs between hold and confirm, with an idempotency key so retries do not charge twice, and expired holds are released by a background job that is safe to run repeatedly."
    signal_source: author
    follow_ups:
      - "How do you stop a bot from holding every seat?"
      - "What happens if payment succeeds but confirmation fails?"
  - question: "What happens to a hold if the server crashes after the hold is written but before the client receives the response?"
    level: intermediate
    answer: "The seat stays held by an owner who never sees the response. Because the hold has an expiry, it is released automatically when the expiry passes. The client can retry the hold with the same idempotency key, and the server returns the existing hold instead of creating a second one. Nothing is lost except a few minutes of availability for that seat, which is the cost the expiry is designed to bound."
    signal_source: author
    follow_ups:
      - "How long should a hold last, and what does the length trade off?"
      - "Who runs the job that releases expired holds, and what if it runs twice?"
  - question: "How do you test a booking system for double sales?"
    level: advanced
    answer: "Write a concurrency test that starts many clients against the same seat, with a real database, and asserts that exactly one hold succeeds and that the number of bookings never exceeds one per seat. Add tests for expired holds, wrong-owner confirmation and duplicate confirm requests. Run load tests with realistic contention, because a test with one client per seat hides the race. Check the invariant after the run with a query: no seat sold more than once, and every sold seat has a booking row."
    signal_source: author
    follow_ups:
      - "How do you reproduce a race that happens only one time in a thousand?"
      - "What invariant would you monitor in production?"
references:
  - title: "Explicit Locking"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/explicit-locking.html
    type: official-docs
    difficulty: advanced
    why: "Row locks and the trade-off of SELECT FOR UPDATE that the capstone avoids."
  - title: "Transaction Isolation"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/transaction-iso.html
    type: official-docs
    difficulty: advanced
    why: "Why a conditional UPDATE re-checks its condition on the current row version."
  - title: "UPDATE"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/sql-update.html
    type: official-docs
    difficulty: intermediate
    why: "The UPDATE ... WHERE and RETURNING semantics used for the seat claim."
  - title: "PostgreSQL Error Codes"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/errcodes-appendix.html
    type: official-docs
    difficulty: intermediate
    why: "The unique_violation (23505) code the booking constraint raises."
  - title: "Date/Time Functions and Operators"
    source: PostgreSQL
    url: https://www.postgresql.org/docs/16/functions-datetime.html
    type: official-docs
    difficulty: intermediate
    why: "now() and interval arithmetic used for hold expiry on the database clock."
  - title: "Distributed locks with Redis"
    source: Redis
    url: https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/
    type: official-docs
    difficulty: advanced
    why: "The alternative lock design and its failure modes, compared with a database claim."
  - title: "Idempotent requests"
    source: Stripe
    url: https://docs.stripe.com/api/idempotent_requests
    type: official-docs
    difficulty: intermediate
    why: "Idempotency keys for holds, confirms and payment retries."
  - title: "node-postgres (pg)"
    source: node-postgres
    url: https://node-postgres.com/
    type: official-docs
    difficulty: beginner
    why: "The Node.js PostgreSQL client and pooling used in the wrapper sketch."
---

## What is it

A ticket booking system sells a fixed set of seats to many buyers at the same time. The core problem is that the same resource is requested by many clients concurrently, and each seat must be sold at most once. The system must also let a buyer hold a seat while they pay, release it if they do not, and confirm it exactly once. This capstone combines the transaction, locking and idempotency ideas from earlier lessons into one design, and verifies the key guarantee with a concurrency test.

## Why does it exist

Booking is a classic place for concurrency bugs. A read-then-write check ("is the seat free? then mark it sold") lets two buyers both pass the check. Real incidents include double-sold seats, customers charged for seats they did not get, and seats locked forever by abandoned checkouts. Each failure comes from a gap between the check and the change, or from a missing expiry.

## Prerequisites

- You should know isolation levels and row locks from [Lesson L010](/learn/transactions-locking/isolation-locking-and-idempotency).
- You should understand indexes and the cost of scanning ([Lesson L008](/learn/databases/sql-nosql-and-storage-internals) and [Lesson L009](/learn/indexing-query/b-tree-indexes-and-query-plans)).
- You should know idempotency keys and error contracts from [Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting).

## How it works internally

**The state machine.** Each seat is `free`, `held` or `sold`. A hold stores an owner and an expiry time. The transitions are:

- `free` to `held`: a buyer places a hold. Allowed only if the seat is free, or if it is held and its hold has expired.
- `held` to `sold`: the holder confirms before the expiry. Allowed only for the holder.
- `held` to `free`: the hold expires, or the holder cancels. Expiry is implicit: a held seat with a past expiry is treated as free by the hold condition, so no job has to run for correctness.

**Atomic claims.** The transition is one statement with the condition in its `WHERE` clause. The database evaluates the condition and performs the change as one operation on the row, so two statements cannot both succeed. This is the same principle as the lost-update fix in Lesson L010, applied to a seat.

**Confirmation.** Confirmation checks the owner and the expiry in the same statement that sells the seat, then inserts a booking row. The `bookings` table has a unique constraint on `seat_id`, so even a bug that inserts twice fails.

**Idempotency.** A buyer's request may be retried after a timeout. Each hold and each confirmation carries a key. The server stores the result under the key, so a retry returns the original outcome instead of a second hold or a second booking.

**Browsing is separate.** The seat map can come from a cache. The cache is a hint: it can show a seat as free when it is held. The hold itself is the authority, and the response tells the buyer the truth.

## Step-by-step execution flow

1. A buyer opens the seat map. The page reads seat states from a cache with a short TTL.
2. The buyer selects seat 7 and the client sends `POST /holds` with an idempotency key.
3. The server runs the hold statement below. One row is returned, and the hold is recorded with an expiry two minutes ahead. If no row is returned, the seat is taken: the server returns `409 Conflict` with a Problem Details body.
4. The buyer pays. The payment provider is called with its own idempotency key.
5. The client sends `POST /holds/{id}/confirm`. The server runs the confirm statement. If it returns no row, the hold has expired or belongs to someone else; the server returns `409` and the payment must be refunded or the customer shown the expired state.
6. A background job releases holds whose expiry has passed. It is optional for correctness, because the hold condition already accepts expired holds, but it keeps the seat map accurate.

## Architecture

```mermaid
flowchart LR
  U[Buyer] --> Q[Waiting room / rate limit]
  Q --> API[Booking API]
  API -->|conditional UPDATE| DB[(PostgreSQL: seats, bookings)]
  API --> P[Payment provider, idempotency key]
  API -->|seat map, short TTL| C[(Redis cache)]
  J[Release job, safe to repeat] --> DB
```

The database is the only authority for seat ownership. The cache, the queue and the job make the system fast or smooth, but none of them decides who owns a seat.

## Real-world analogy

A theatre box office with one pen per seat on a clipboard. The clerk who writes a name next to a seat is the only one who can write on that line, and the pen only works if the line is blank or the previous name has been crossed out because its time ran out. The ticket is printed only when the person who wrote the name comes back before the time runs out and shows the same receipt. The clipboard is the single source of truth; the seat map pinned on the wall is only a guide.

## Practical example

The hold and confirm statements below were run against a local PostgreSQL 16 instance with a table of 50 seats. The hold uses a conditional `UPDATE` with `RETURNING`; the confirm uses a `WITH` clause that sells the seat and records the booking.

```sql
-- Hold: free, or held with an expired hold.
update seats
   set status = 'held', hold_owner = $1, hold_until = now() + interval '2 minutes', version = version + 1
 where id = $2
   and (status = 'free' or (status = 'held' and hold_until < now()))
returning id;

-- Confirm: only the holder, only before expiry.
with c as (
  update seats
     set status = 'sold', hold_owner = null, hold_until = null, version = version + 1
   where id = $2 and status = 'held' and hold_owner = $1 and hold_until > now()
  returning id
)
insert into bookings (seat_id, buyer)
select id, $1 from c;
```

The tests and their results:

| Case | Expected | Result |
|---|---|---|
| 200 concurrent hold attempts on seat 7 | 1 winner | 1 winner |
| Second booking row for seat 9 (bug simulation) | rejected | rejected by `bookings_seat_id_key` |
| Takeover of a live hold (seat 11, not expired) | 0 rows | 0 rows |
| Takeover of an expired hold (seat 11) | 1 row | 1 row |
| Confirm by a buyer who does not hold the seat | 0 rows | 0 rows |
| Confirm after the hold expired | 0 rows | 0 rows |
| Confirm by the holder before expiry | seat sold, 1 booking | `sold`, version 1, 1 booking |

The race test ran 200 `psql` processes in parallel. Each process is a separate connection, so the database arbitrates the race, not the test client.

## Production-level code examples

The same statements in an application with a parameterised client. The `RETURNING` result decides the HTTP response. **Not executed in this lab:** the TypeScript wrapper below was not run against a database; only the SQL statements above were run. Treat the wrapper as a sketch until it has its own integration test.

```ts
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 20 });

export async function holdSeat(seatId: number, buyer: string): Promise<{ holdId: number } | null> {
  const { rows } = await pool.query(
    `update seats
        set status = 'held', hold_owner = $1, hold_until = now() + interval '2 minutes', version = version + 1
      where id = $2 and (status = 'free' or (status = 'held' and hold_until < now()))
     returning id`,
    [buyer, seatId],
  );
  return rows.length === 1 ? { holdId: seatId } : null; // null: the seat is taken, respond 409
}

export async function confirmSeat(seatId: number, buyer: string): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const { rowCount } = await client.query(
      `with c as (
         update seats set status = 'sold', hold_owner = null, hold_until = null, version = version + 1
          where id = $2 and status = 'held' and hold_owner = $1 and hold_until > now()
         returning id)
       insert into bookings (seat_id, buyer) select id, $1 from c`,
      [buyer, seatId],
    );
    await client.query('commit');
    return rowCount === 1;
  } catch (err) {
    await client.query('rollback');
    throw err; // unique violation on bookings.seat_id is a bug: surface it, do not hide it
  } finally {
    client.release();
  }
}
```

The `pool` is created at module load and reused across requests, and the connection count is capped so that the database is not overwhelmed during the spike.

## Trade-offs

- **Hold length.** A long hold lets buyers finish payment, but it locks seats from others. A short hold frees seats quickly but may expire during payment. Two minutes is a common starting point; measure payment latency to choose it.
- **Database arbitration versus a queue per seat.** The database handles the race correctly and simply. A queue per event gives fairer ordering at the cost of more moving parts.
- **Waiting room versus direct access.** A waiting room smooths traffic and protects the database, but it adds latency and a component that must work.
- **Cache freshness versus accuracy.** A stale seat map shows seats that are gone. The hold response corrects it, which is a better experience than a slow, always-fresh map.

## Performance implications

- The hold statement updates one row by primary key. Under contention on one popular seat, many transactions wait on that row's lock; each waits briefly and then fails, which is cheap.
- For a sold-out event, most hold requests fail. Make the failure path cheap: no payment call, no logging of full bodies, a 409 response.
- The partial condition on `status` helps only if you query for free seats. Index `(event_id, status)` for the seat map query and keep the hold update on the primary key.
- Connection pool size limits concurrency at the database. Pool sizes that are too large cause lock queues and timeouts.

## Security considerations

- Bots can hold every seat and abandon them. Rate limit holds per account and per IP, require a verified account to hold, and limit the number of seats per hold.
- Hold and confirm must authenticate the buyer. The `buyer` value in the examples must come from the verified session, not the request body.
- Payment webhooks and confirmation calls need signature checks, as in the webhook scenario in this course ([S002](/learn/scenarios/S002-payment-webhook-delivered-twice)).
- Ticket codes must not be guessable. Use random identifiers, not sequential seat numbers.

## Scalability considerations

- The hottest rows are the popular seats and the event's aggregate counters. Avoid a single counter row updated on every sale; compute availability from seat rows.
- Shard by event. Each event's seats live together, so a sale does not touch other events.
- Serve the seat map from a read replica or cache. Only the hold and confirm paths need the primary.
- Load test with contention that matches reality: many buyers on a small set of popular seats.

## Common mistakes

- **Check then write.** A `select` followed by an `update` lets two buyers pass the check.
- **No expiry on holds.** One abandoned checkout blocks a seat forever.
- **Confirm without the owner check.** Any request can sell a seat it does not hold.
- **Using the cache as the authority.** A stale hit sells a seat twice.
- **Retrying payment without an idempotency key.** A timeout can charge the buyer twice.
- **Testing with one client.** The race appears only with concurrency.

## Edge cases and failure scenarios

- **Payment succeeds but confirmation fails.** The hold has expired or the database is unavailable. The system must refund the payment, using a durable record of the attempt. A compensation job handles this, as in the saga lesson ([Lesson L013](/learn/microservices-events/microservices-sagas-and-the-outbox)).
- **Client retries confirm after a timeout.** The first confirm may have succeeded. The second returns `409` because the seat is no longer held by the buyer. The client must look up the booking by its key rather than assume failure.
- **Hold expires during payment and another buyer takes the seat.** The confirm is rejected and the buyer's payment is refunded. The buyer sees a clear message.
- **Clock differences.** The expiry uses the database's `now()`, so all application servers agree on expiry regardless of their clocks.
- **Database failover during a hold.** An in-flight transaction is lost and the client sees an error. The idempotency key lets the retry resolve it.

## Debugging and troubleshooting

1. **Find who holds a seat.** `select id, status, hold_owner, hold_until from seats where id = $1`.
2. **Find lock waits.** Query `pg_stat_activity` and `pg_locks` for transactions waiting on the seat row (see [Lesson L010](/learn/transactions-locking/isolation-locking-and-idempotency)).
3. **Check the invariant.** `select seat_id, count(*) from bookings group by seat_id having count(*) > 1` must return nothing. `select id from seats where status = 'sold'` must match `bookings`.
4. **Measure the hold conflict rate.** A high rate of `409` on holds is expected for popular events; a high rate for unpopular ones suggests a bug.
5. **Trace an abandoned hold.** Find holds past expiry that are still `held` and check that the release job runs.

## Best practices

- Put the availability rule in the `WHERE` clause of one statement.
- Give every hold an expiry and make the hold condition accept expired holds.
- Require the owner and the expiry in every confirm.
- Enforce one booking per seat with a database constraint.
- Use idempotency keys on hold, confirm and payment calls.
- Test the race with concurrent clients against a real database, and check the invariant after each run.
- Treat the cache as a hint and the database as the authority.

## Frequently asked questions

**Why not use a Redis lock for the hold?** A lock can expire or be lost during failover, and the lock and the booking are two separate writes. Doing the claim in the database keeps the rule and the data together.

**Why not `SELECT ... FOR UPDATE`?** It works, but it holds a lock while the application does its work and it is easy to hold for too long. A conditional update does the check and the change in one short statement.

**Do I need SERIALIZABLE isolation?** Not for this rule. The conditional update is correct at READ COMMITTED, because each statement re-evaluates the condition on the current row version.

**Where does the release job run?** Anywhere that can run it repeatedly. It only updates expired holds, so a second run changes nothing.

## Interview questions

**Q: Design the seat selection flow for a sale that opens to 100,000 buyers at once.**
Browse from a cache with short TTLs. Hold with one conditional write that records the owner and expiry. Confirm with a second conditional write that checks owner and expiry and inserts a booking under a unique constraint. Use a waiting room to smooth the spike, and idempotency keys across payment.

**Q: What happens if the server crashes after writing a hold but before responding?**
The seat stays held until the expiry, then becomes available. The client retries with the same key and receives the existing hold. The only cost is bounded unavailability.

**Q: How do you test for double sales?**
Use many concurrent clients against a real database, assert exactly one winner per seat, check the booking invariant afterwards, and add cases for expired holds, wrong owners and duplicate confirms.

## Practical assignment

1. Run the hold and confirm statements against a local PostgreSQL. Reproduce the 200-buyer race and confirm one winner.
2. Build an HTTP API around `holdSeat` and `confirmSeat`. Add idempotency keys stored in a table with a unique constraint, and return the original response on retry.
3. Write a release job and prove it is safe to run twice.
4. Load test the hold endpoint with 1,000 concurrent clients on 20 seats. Report the success count, the conflict count and the p95 latency, and check the invariant after the run.

## Revision notes

- Seat states: free, held (owner and expiry), sold.
- Hold: one conditional `UPDATE` that accepts free seats and expired holds.
- Confirm: one statement that checks owner and expiry and sells the seat; insert the booking under a unique constraint.
- Expiry makes abandoned holds self-healing; the release job only tidies the map.
- Idempotency keys make retries return the original outcome.
- The cache is a hint. The database is the authority.
- Test with real concurrency and check the invariant after every run.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
