---
id: S070
title: "A nightly CSV import overwrites product descriptions that marketing edited the same afternoon"
difficulty: intermediate
module: transactions-locking
scale_assumptions: "Hypothetical: 80,000 products; the supplier's CSV is imported nightly and contains every product; marketing edits about 300 descriptions a day in the admin tool. Numbers are for this exercise."
status: drafted
---

## Problem

A marketing edit made at 15:00 is overwritten at 02:00 by the supplier import, which writes the supplier's description for every product. The edit is lost, and nobody notices until a customer sees the old text.

## Constraints

- Edits made by people must not be lost to a machine update.
- Supplier updates must still apply to fields the business does not override.
- The conflict must be visible to whoever owns the field.

## Naive approach

Overwrite every field from the CSV each night.

## Why it fails

The import has no knowledge of who last changed each field. A full overwrite treats a deliberate business edit as stale data.

## Possible solutions

1. **Ownership per field.** Each field records its source of truth: supplier or business. The import updates only supplier-owned fields, and an override is recorded when the business edits a supplier field.
2. **Version check.** The import compares the supplier's last-changed value with the stored one and skips rows where the business has a newer edit, recording the skip.
3. **Review queue** for differences in fields with overrides, so a person decides.

Use option 1 for the design and option 3 for differences that need a human. Option 2 is useful when the supplier provides a change date.

## Recommended architecture

- Overrides table: product, field, value, editor, time.
- Import computes a diff, applies supplier-owned changes, and writes conflicts to the review queue.
- Admin tool shows a badge on overridden fields with a reset action.

## Execution flow

1. Marketing edits the description; an override row is created.
2. The import sees the supplier's new description for that product; the field has an override, so the import records a conflict and keeps the business text.
3. The team reviews the conflict list each morning and accepts or resets.

## Trade-offs

- Overrides accumulate; a periodic review removes obsolete ones.
- A review queue needs staffing; set a default for rows nobody reviews.

## Edge cases

- **A product removed by the supplier** must not delete a product with business edits; mark it discontinued instead.
- **A partial CSV** that is missing rows must not be treated as deletions; require a complete file or a separate delete feed.

## Failure recovery

- A bad import can be undone with the previous snapshot; keep one per run.

## Testing strategy

- Import, edit, import again; assert the edited field keeps the business value and the conflict is listed.
- Import a CSV missing 1,000 rows; assert no products are deleted.

## Interview cross-questions

1. Why is a full overwrite unsafe? (Answer: it ignores which system is the current source of truth for each field.)
2. What does an override record? (Answer: who changed the field, when, and that the field no longer follows the supplier.)
3. Why not delete missing products? (Answer: a partial file would delete good data.)
