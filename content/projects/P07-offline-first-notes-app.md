---
id: P07
title: "Offline-first notes app"
difficulty: advanced
modules: [react-native, advanced-react, databases]
summary: "A mobile notes app that works with no network, queues edits, syncs without losing or duplicating any change, and shows conflicts honestly."
status: drafted
---

## Problem

Users write notes on phones that lose signal on the underground, in planes and in basements. Edits made offline must reach the server exactly once, in order where it matters, and two devices editing the same note must not silently overwrite each other.

## Requirements

- Read and write notes with no network.
- A mutation queue with retries, backoff and idempotency keys ([Lesson L006](/learn/react-native/new-architecture-offline-first-mobile)).
- Conflicts: detected by version, and shown to the user with both versions.
- Store state so that the UI re-renders only what changed ([Lesson L005](/learn/advanced-react/rendering-state-and-external-stores)).

## Architecture

- Local store on the device with the notes and the pending queue.
- Sync endpoint with per-note version numbers and an idempotency key per mutation.
- The server keeps the last applied mutation ID per client to make replays harmless.
- UI subscribes to selected slices of the store.

## Key decisions to record

- Conflict policy: last write wins, merge, or ask the user. Decide per field if you can.
- Queue ordering: which mutations must stay ordered.
- What happens when the device storage is full.

## Milestones

1. Local store and an editor that works offline.
2. Mutation queue with the offline-queue logic already in `src/lib/offline-queue.ts`.
3. Server sync with versions and idempotency keys.
4. Conflict UI and a test with two simulated devices.

## Tests to write

- The queue drains once when the network returns, even if the send repeats.
- Two devices edit one note: one conflict is detected, and neither edit is lost.
- A permanent server error stops retries and reports to the user.
- Render-count test: editing one note does not re-render the list of others.

## Definition of done

The two-device test passes, the queue survives an app restart, and the conflict policy is written in the README.

## Extensions

Attachments, end-to-end encryption of note bodies, and background sync.
