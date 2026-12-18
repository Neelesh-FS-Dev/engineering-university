---
id: S180
title: "Typing in a row's input appears in the wrong row after the list is sorted"
difficulty: beginner
module: advanced-react
scale_assumptions: "Hypothetical: an editable table of 200 rows; each row holds an input with local state; rows are keyed by their index in the array; users sort the table. Numbers are for this exercise."
status: drafted
---

## Problem

After sorting, text typed into one row appears in a different row. Local input state stays attached to the position in the list, not to the record it belongs to.

## Constraints

- Each row's local state must follow its record.
- Sorting must be fast.
- Keys must be stable across renders.

## Naive approach

Use the array index as the key, since it is always available.

## Why it fails

React matches elements by key between renders. An index key means the element at position 3 is always the same component, so after sorting, the state from the old row 3 stays in position 3, now showing another record.

## Possible solutions

1. **Use a stable identifier** from the record, such as its database ID, as the key.
2. **Move the state up** to the record's owner if the input value must survive re-sorting, so it is keyed by the record too.
3. **Avoid local state** where possible and derive input from the record's data.

Use option 1 always. Option 2 is for state that must be kept across other changes.

## Recommended architecture

- Keys from record IDs, never from positions, for any list that can reorder or filter.
- Editable state held with the record when it must persist.

## Execution flow

1. Each row renders with its record's ID as its key.
2. Sorting moves the elements, and React keeps each element's state with its key.
3. The text typed in a row stays with that row after sorting.

## Trade-offs

- Records without IDs need one assigned at creation; do it once, not on each render.
- Some lists genuinely have no stable identity; say so and use a generated key stored with the record.

## Edge cases

- **Duplicate keys** cause warnings and unpredictable behaviour; check that IDs are unique.
- **Keys that change** on each save remount the row and lose focus; keys must not depend on editable fields.

## Failure recovery

- A bug report of values in the wrong row is checked first for index keys.

## Testing strategy

- Type into row 1, sort so it moves to row 5, and assert the text stays with the original record.
- Assert no duplicate key warnings appear for the list.

## Interview cross-questions

1. Why does React need keys? (Answer: to match elements between renders, so it can tell which one is which when the list changes.)
2. Why are index keys wrong for reordering? (Answer: the key then describes the position, not the record, so state follows the position.)
3. What should a key depend on? (Answer: something that identifies the record and does not change when the user edits it.)
