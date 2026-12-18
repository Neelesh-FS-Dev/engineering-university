---
id: S153
title: "Rebuilding the product search index takes the search offline for an hour every time the mapping changes"
difficulty: intermediate
module: databases
scale_assumptions: "Hypothetical: a search index with 30 million documents; a full rebuild takes 70 minutes; mapping changes happen about monthly; search must stay available with less than 5 minutes of staleness. Numbers are for this exercise."
status: drafted
---

## Problem

Changing how a field is analysed means rebuilding the index. Search is taken offline during the rebuild, and the outage is visible to customers every month.

## Constraints

- Search must stay available during rebuilds.
- Staleness during rebuild must stay under five minutes.
- Rollback to the old index must be possible.

## Naive approach

Drop the index and rebuild it in place.

## Why it fails

Dropping the index removes every result until the new one is complete. Updating in place can mix old and new analysis settings, giving inconsistent results.

## Possible solutions

1. **Build a new index alongside the old one**, fed from the source of truth and from change events, then switch the alias that queries use.
2. **Keep the old index** until the new one is verified, so rollback is a single alias change.
3. **Dual-write** new changes to both indexes during the build, so the new one catches up without a gap.

Use all three. The alias gives an atomic switch, the kept index gives rollback, and dual writes keep the gap under the target.

## Recommended architecture

- Queries address an alias, not an index name.
- Rebuild job reads the source in batches, with a version in the index name.
- Verification compares sample queries between the two indexes before switching.

## Execution flow

1. The new index is created with the new mapping and filled from the source.
2. Changes arriving during the build are written to both indexes.
3. Verification passes; the alias moves to the new index in one operation.

## Trade-offs

- Two indexes double storage during the build.
- Dual writes add failure modes; a missed write leaves a gap that the verification must catch.

## Edge cases

- **Deletes** during the build must reach the new index too ([Scenario S069](/scenarios/S069)).
- **Long rebuilds** can outlive the change they were started for; check the target before switching.

## Failure recovery

- If the new index misbehaves after the switch, move the alias back to the old index, which remains until the next review.

## Testing strategy

- Run a sample set of queries against both indexes and assert the top results match within a tolerance.
- Assert the alias switch leaves no window with no index.

## Interview cross-questions

1. Why use an alias? (Answer: applications address a stable name, and the switch between indexes is a single change.)
2. Why keep the old index? (Answer: it makes rollback a metadata change rather than a rebuild.)
3. What is the risk of dual writes? (Answer: one side can miss a write without anyone noticing, so verification is essential.)
