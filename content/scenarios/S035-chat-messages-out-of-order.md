---
id: S035
title: "Chat messages appear out of order after a reconnect"
difficulty: advanced
module: realtime
scale_assumptions: "Hypothetical: a group chat with 200 members; messages are sent through several gateways; clients reconnect after network changes; order must match the server's acceptance order within a room. Numbers are for this exercise."
status: drafted
---

## Problem

Users see message 12 before message 11 after reconnecting on a train. The messages were sent in the right order, but the client appended what it received as it arrived, and the replay from the server interleaved with live messages.

## Constraints

- Each room must show a single, consistent order to every member.
- Reconnects must not drop or duplicate messages.
- The client must render promptly, even while catching up.

## Naive approach

Append every message to the end of the list as it arrives, and replay missed messages on reconnect.

## Why it fails

Replay and live messages arrive on the same socket, and the server may send a live message before the replay finishes. Appending by arrival time reflects network timing, not the room's order.

## Possible solutions

1. **Server-assigned sequence numbers per room**, as in [Lesson L015](/learn/realtime/websockets-and-realtime-systems). The client sorts by sequence and ignores duplicates, so arrival order does not matter.
2. **Client buffers live messages** until the replay finishes, then merges by sequence.
3. **Gap detection.** If the client has sequence 11 and receives 13, it requests 12 before rendering 13.

Use option 1 with option 3. Option 2 is a fallback when the protocol cannot be changed quickly.

## Recommended architecture

- Each message gets a room sequence at acceptance, in the database or a sequencer.
- Clients store the last applied sequence, request replay from it, and insert messages by sequence.
- Messages with a sequence below the last applied are duplicates and are ignored.

## Execution flow

1. Client reconnects with last sequence 10.
2. The server sends 11 and 12 as replay, then 13 live.
3. The client inserts each by sequence; if 13 arrives before 12, it waits and fills the gap.

## Trade-offs

- A sequencer for each room is a single point of ordering; shard by room and accept that different rooms have independent orders.
- Optimistic local messages need a temporary ID and reconciliation with the server sequence.

## Edge cases

- **Sender's own message** appears locally first, then is replaced by the server version with its sequence.
- **Server restart** resets nothing if sequences are stored durably.

## Failure recovery

- If a gap cannot be filled (evicted from the replay buffer), the client reloads the room's history from the database.

## Testing strategy

- Deliver messages 1 to 10 out of order over a fake socket; assert the rendered order is 1 to 10.
- Reconnect at sequence 5 with live messages during replay; assert no duplicates and no gaps.

## Interview cross-questions

1. Why is arrival order not the room order? (Answer: different routes and retries change arrival times.)
2. Where should sequence numbers be assigned? (Answer: once, at acceptance, by the component that owns the room's order.)
3. How do you handle a message that never arrives? (Answer: gap detection with a request for the missing sequence, and a fallback to the database.)
