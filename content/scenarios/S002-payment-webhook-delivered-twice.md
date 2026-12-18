---
id: S002
title: "A payment webhook arrives three times"
difficulty: intermediate
module: auth-security
scale_assumptions: "Hypothetical: 50 webhooks per second at peak; the payment provider retries on any non-2xx response or timeout over 10 seconds; each event is delivered at least once. Numbers are for this exercise."
status: drafted
---

## Problem

The payment provider sends a `payment.succeeded` webhook. Your handler marks the order paid and sends a confirmation email. The provider did not receive a 2xx response in time, so it sent the same event again, twice more. Each copy must have the same effect as one.

## Constraints

- Delivery is at least once. The provider documents retries, so duplicates are normal.
- The handler must respond within the provider's timeout.
- The confirmation email must go out exactly once.
- Webhooks are unauthenticated HTTP requests from the internet, so the signature must be verified before anything else.

## Naive approach

```js
app.post('/webhooks/payments', async (req, res) => {
  const event = req.body;
  await markOrderPaid(event.data.orderId);
  await sendConfirmationEmail(event.data.orderId);
  res.sendStatus(200);
});
```

## Why it fails

- The second delivery marks the order paid again and sends a second email.
- A slow email provider makes the handler exceed the timeout, which triggers another retry, which makes the problem worse.
- Without a signature check, anyone can send a fake `payment.succeeded` event and mark an unpaid order as paid.

## Possible solutions

1. **Verify, then record the event ID.** Store each event ID in a table with a unique constraint. The insert either succeeds (first delivery) or fails (duplicate), and only the first delivery runs the effects.
2. **Make the effects idempotent.** `UPDATE orders SET status = 'paid' WHERE id = $1 AND status <> 'paid'` makes the state change safe to repeat, but it does not stop side effects such as emails.
3. **Move side effects to a queue.** Acknowledge the webhook quickly after recording the event, and process effects asynchronously with retries.

Use options 1 and 3 together, with option 2 as a backstop for the state change.

## Recommended architecture

1. Read the raw body. Verify the provider's signature (an HMAC over the timestamp and body, with a shared secret) and reject events with timestamps outside a tolerance window, such as five minutes.
2. In one transaction, insert `(event_id, received_at)` into `processed_events` with a unique key on `event_id`. If the insert conflicts, return 200 and stop.
3. In the same transaction, insert an outbox row for the confirmation email.
4. Commit and return 200 to the provider. A separate worker sends the email from the outbox, with retries and a dead-letter queue for permanent failures.

```sql
CREATE TABLE processed_events (
  event_id     TEXT PRIMARY KEY,
  received_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

## Execution flow

1. Delivery 1 arrives. The signature verifies. The insert into `processed_events` succeeds. The order is marked paid, and an outbox row is written. The handler returns 200.
2. Delivery 2 arrives 30 seconds later, because the provider's network to you was slow. The insert conflicts on `event_id`, so the handler returns 200 without changing anything.
3. The worker sends one email from the outbox row.

## Trade-offs

- Recording event IDs needs storage and a cleanup job. Keep them for longer than the provider's maximum retry window, which you should look up in its documentation.
- Returning 200 before the email is sent means the email may fail after the payment was recorded. The outbox pattern makes that failure retryable rather than lost.

## Edge cases

- **Two different events for the same order.** A refund and a payment can arrive out of order. Use the event's timestamp or sequence number when the provider supplies one, and do not let an older event overwrite newer state.
- **Crash between the insert and the commit.** The transaction rolls back, so the event is not recorded and the provider retries. Nothing is half-applied.
- **Signature verification with a parsed body.** If the framework parses JSON before your handler, the bytes you hash may differ from the bytes the provider signed. Capture the raw body.

## Failure recovery

- A worker that crashes mid-send leaves the outbox row unsent. The next worker picks it up. The email provider's idempotency key, set to the outbox row ID, prevents a duplicate send if the crash happened after the send but before the mark.
- Monitor the age of the oldest unprocessed outbox row. A growing age means the worker is stuck.

## Testing strategy

- Replay the same signed payload five times concurrently and assert one `processed_events` row, one paid transition and one outbox row.
- Send a payload with a bad signature and assert no database change.
- Send a payload with a timestamp outside the tolerance window and assert rejection.
- Kill the worker during an email send and assert exactly one email after restart, using a fake email provider that honours idempotency keys.

## Interview cross-questions

1. Why not rely on the provider never sending duplicates? (Answer: at-least-once delivery is the contract; retries happen on timeouts even when the first delivery succeeded.)
2. Why verify the signature before reading the event ID? (Answer: an unverified event ID can be used to block a real event, so the signature must gate everything else.)
3. Why is an outbox better than sending the email inside the transaction? (Answer: an external call inside a database transaction can hold locks for seconds and cannot be rolled back. The outbox keeps the database work short and makes the external call retryable.)
