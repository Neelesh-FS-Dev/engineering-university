---
id: S064
title: "A WebSocket endpoint accepts connections from anyone and streams private account events"
difficulty: advanced
module: realtime
scale_assumptions: "Hypothetical: a live notifications endpoint with 60,000 connected clients; the handshake is an HTTP upgrade; the client sends a session cookie; a security review found no check after the upgrade. Numbers are for this exercise."
status: drafted
---

## Problem

The notifications socket checks nothing during the upgrade, then subscribes the client to a topic named after the user ID in the query string. Anyone who guesses an ID receives that user's private events.

## Constraints

- Authentication must happen before any event is sent.
- Browser clients cannot set arbitrary headers on the WebSocket handshake.
- Subscriptions must be limited to what the user may read.

## Naive approach

Accept the upgrade and read the user ID from the URL.

## Why it fails

The URL is controlled by the client. The server treats its claim as identity and sends events for any ID. This is an authorisation failure at the subscription level.

## Possible solutions

1. **Authenticate the upgrade request** using the session cookie, checked against the session store, before completing the handshake. Reject with 401 if it is invalid.
2. **Derive the subscription from the authenticated identity**, never from the query string. Any requested topic is checked against the user's permissions.
3. **Origin check** on the upgrade request to block cross-site connections from other pages in the browser. The [WebSocket security notes on MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket) cover the handshake; the origin check is in the server's control.

Use all three. The first two are the critical fixes; the origin check blocks cross-site hijacking of the browser's cookies.

## Recommended architecture

- Upgrade handler validates the cookie, the origin and the session before the socket object is created.
- The room the client joins is computed server-side from the identity.
- Messages carry the room name, and the server drops any message the client was not subscribed to.

## Execution flow

1. Browser requests the upgrade with its cookie and origin.
2. The server checks origin, validates the session, and records the user ID on the connection.
3. Subscriptions are created only for that user's own notification room.

## Trade-offs

- Session validation on the upgrade adds a lookup per connection, not per message.
- Long-lived sockets must end when a session is revoked; check revocation periodically or on sensitive events ([Scenario S020](/scenarios/S020)).

## Edge cases

- **Session expires while connected**: the server closes the socket with a policy code.
- **Mobile clients** that cannot send cookies need a token in a protocol header or a first message; the same validation applies.

## Failure recovery

- If the session store is down, reject new connections; existing connections stay until they expire.

## Testing strategy

- Connect without a cookie: assert the upgrade is refused.
- Connect as user A and request user B's room: assert no events for B arrive.
- Connect from a foreign origin: assert refusal.

## Interview cross-questions

1. Why is the query string not identity? (Answer: the client writes it, so any value can be claimed.)
2. What does an origin check protect against? (Answer: a page on another site causing the browser to connect with the user's cookies.)
3. When must a socket be closed? (Answer: when the session is revoked or expires.)
