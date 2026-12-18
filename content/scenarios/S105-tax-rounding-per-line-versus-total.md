---
id: S105
title: "The invoice total differs from the sum of its lines by one penny on some orders"
difficulty: intermediate
module: databases
scale_assumptions: "Hypothetical: orders with 3 to 40 lines; tax at 20 percent per line; the invoice total is calculated on the order's grand total; about 3 percent of invoices show a one-penny difference. Numbers are for this exercise."
status: drafted
---

## Problem

Customers notice an invoice where the lines do not add up to the total by one penny. Accounting reconciles against the lines, and the difference creates work each month.

## Constraints

- Lines and totals must agree on every invoice.
- The rounding rule must match what the tax authority requires for the jurisdiction.
- Money must stay in integer minor units ([Scenario S092](/scenarios/S092)).

## Naive approach

Compute tax on the total and round it once.

## Why it fails

Rounding the total does not match rounding each line. The sum of rounded line taxes can differ from the rounded tax on the sum by a penny, and the invoice shows both numbers.

## Possible solutions

1. **Round per line and sum**, so each line and the total agree by construction.
2. **Round on the total and allocate the difference** to one line, using a defined rule such as the largest line.
3. **Follow the jurisdiction's rule** explicitly, since some authorities require one approach; check their published guidance.

Use the rule the jurisdiction requires first. Where the choice is open, option 1 is the simplest to keep consistent.

## Recommended architecture

- A tax function that takes lines in minor units and returns line tax and totals in one place.
- Tests with fixtures that cover the penny cases.
- Invoice rendering reads totals from the calculation, never recomputes them.

## Execution flow

1. Each line's net amount is computed in pence.
2. Tax is rounded per line; the invoice total is the sum of net and rounded tax.
3. The invoice displays the same numbers the calculation produced.

## Trade-offs

- Per-line rounding can differ from a total-level calculation by pennies on large orders; the rule must be documented.
- Changing the rule later changes historical comparisons; store the rule version with each invoice.

## Edge cases

- **Discounts applied to the total** must be allocated to lines before tax, or the totals will not agree.
- **Refunds** must reverse the same allocation.

## Failure recovery

- Corrected invoices are issued as credit notes and new invoices, not edited.

## Testing strategy

- Property test: for random lines, the sum of line totals equals the invoice total.
- Fixed fixtures for the known penny cases from accounting's examples.

## Interview cross-questions

1. Why do totals disagree with lines? (Answer: rounding at different levels produces different results.)
2. Why store the rule version? (Answer: past invoices must be explained under the rule that produced them.)
3. Why not recompute totals at render time? (Answer: the rendered number could drift from the stored one.)
