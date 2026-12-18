---
id: S157
title: "Users who closed their laptops appear online for up to fifteen minutes in the presence list"
difficulty: intermediate
module: realtime
scale_assumptions: "Hypothetical: a team chat with presence; clients send a heartbeat every 30 seconds; the server marks a user offline after 15 minutes without a heartbeat; about 50,000 concurrent users. Numbers are for this exercise."
status: drafted
---

## Problem

When someone closes their laptop without signing out, the presence list keeps them green for fifteen minutes. Colleagues send messages expecting a reply and get none.

## Constraints

- Presence must reflect reality within about a minute.
- Heartbeats must not overload the server.
- Temporary network blips must not flip users offline constantly.

## Naive approach

Shorten the offline timeout to one minute.

## Why it fails

A one-minute timeout flaps on normal network changes, and the server still learns about departures only through missed heartbeats. Each heartbeat also costs more when there are many users.

## Possible solutions

1. **Use the socket close** as a fast signal, with a short grace period, so a clean disconnect marks the user offline quickly.
2. **Heartbeats with a short timeout** over the open connection, so a silent client is detected in the heartbeat interval, as in [Lesson L015](/learn/realtime/websockets-and-realtime-systems).
3. **Grace period** of 20 to 30 seconds before going offline, so brief network changes do not flap the status.
4. **Presence as a derived view** computed from connection state, not stored per user.

Use options 1, 2 and 3 together. Option 4 describes where the state should live.

## Recommended architecture

- Connection registry per user, updated on connect and close.
- Heartbeat over the socket every 20 seconds with a timeout of 45 seconds.
- A grace period before publishing an offline change.

## Execution flow

1. A laptop lid closes; the socket stops responding.
2. The heartbeat timeout fires within 45 seconds; the grace period runs for 30 seconds.
3. The presence change is published; the list shows the user offline within about a minute.

## Trade-offs

- A tighter heartbeat costs more messages; measure the cost at the user count.
- Grace periods delay truth slightly to avoid flapping.

## Edge cases

- **Multiple devices** for one user: online if any connection is open.
- **Mobile background** suspends sockets; the app should report background as away, not online.

## Failure recovery

- If the presence service restarts, clients reconnect and republish their state; the server's view converges.

## Testing strategy

- Kill a client's connection without a close frame; assert offline within the target window.
- Simulate a 10-second network blip; assert the status does not flip.

## Interview cross-questions

1. Why isn't a long timeout acceptable? (Answer: colleagues act on wrong information for the whole timeout.)
2. Why use a grace period? (Answer: short network interruptions are normal and should not change the status.)
3. What does multi-device presence need? (Answer: a user is online while any connection is open.)
