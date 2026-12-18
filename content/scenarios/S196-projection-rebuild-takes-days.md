---
id: S196
title: "Rebuilding a read model from the event history takes four days, so a bug in the projection can't be fixed in time"
difficulty: advanced
module: microservices-events
scale_assumptions: "Hypothetical: an event-sourced system with 900 million events; the read model is rebuilt by replaying all events one at a time; a projection bug affects customer balances. Numbers are for this exercise."
status: drafted
---

## Problem

A bug in the projection that builds customer balances needs a rebuild from the events. Replaying every event one at a time takes four days, during which balances are wrong.

## Constraints

- Balances must be correct quickly after a fix.
- The event history must remain the source of truth.
- Rebuilds must not disturb live reads more than needed.

## Naive approach

Fix the bug and wait for the replay.

## Why it fails

Four days of wrong balances is not acceptable, and the replay is single-threaded for a reason that is not understood.

## Possible solutions

1. **Parallel replay by partition**, where events for different customers are replayed concurrently, while each customer's events stay in order.
2. **Snapshots** at regular points, so a rebuild starts from the latest snapshot and replays only later events.
3. **Shadow projection**: build the corrected projection alongside the live one, verify it, then switch reads over ([Scenario S153](/scenarios/S153)).
4. **Correct in place for affected customers** when the bug's effect can be computed directly.

Use options 1 and 2 for speed, option 3 to switch safely, and option 4 when the affected set is known.

## Recommended architecture

- Events partitioned by customer, so per-customer order is kept while partitions run in parallel.
- Periodic snapshots of the projection state.
- Shadow projection with comparison before switch-over.

## Execution flow

1. The corrected projection is built in a shadow table from the latest snapshot, replaying partitions in parallel.
2. A comparison with the live balances highlights the differences the fix should explain.
3. Reads switch to the corrected projection in one change, and the old one is kept until verified.

## Trade-offs

- Parallel replay needs partition-aware code and enough capacity to run it.
- Snapshots must be produced and checked, and they become another artefact to maintain.

## Edge cases

- **Events that depend on other customers** (transfers) cannot be replayed independently; handle them with a defined ordering.
- **Live events during the rebuild** must reach the shadow projection too.

## Failure recovery

- If the corrected projection shows unexpected differences, the switch is delayed and the live projection remains in use.

## Testing strategy

- Rebuild a sample of customers from scratch and compare with the expected balances.
- Assert the parallel replay gives the same result as a single-threaded replay on a copy.

## Interview cross-questions

1. Why is a snapshot useful? (Answer: a rebuild starts from recent state rather than from the first event.)
2. What must parallel replay preserve? (Answer: the order of events for each entity.)
3. Why build a shadow projection? (Answer: it allows verification before any customer sees the new numbers.)
