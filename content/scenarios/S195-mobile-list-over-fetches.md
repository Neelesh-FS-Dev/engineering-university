---
id: S195
title: "The order list downloads 400 KB per page on mobile because the API returns every field of every related record"
difficulty: intermediate
module: react-native
scale_assumptions: "Hypothetical: an order list page of 20 items; each order embeds full product, seller and address records; the list shows only the order date, status and total; mobile users on slow networks. Numbers are for this exercise."
status: drafted
---

## Problem

Each page of the order list is 400 KB, most of it product descriptions and address details that the list never shows. On slow networks, the list takes seconds to appear.

## Constraints

- Detail screens still need full data.
- The list must stay simple to use.
- The fix must not break other clients of the same API.

## Naive approach

Compress the responses.

## Why it fails

Compression helps with size but still transfers and parses data the screen does not use. Parsing 400 KB on a low-end device also costs time.

## Possible solutions

1. **Sparse fieldsets** that let the client request only the fields the list uses.
2. **A list-specific endpoint or representation** that returns the summary shape, with the detail endpoint for full records.
3. **Pagination size** tuned for the device and network.

Use option 2 for a stable design and option 1 when many screens need different shapes. Option 3 is a tuning step.

## Recommended architecture

- List endpoint returns order summaries: ID, date, status, total, and a product count.
- Detail endpoint returns the full order.
- Compression enabled on both.

## Execution flow

1. The list requests a summary page; the response is about 15 KB.
2. Tapping an order requests its detail endpoint, which returns the full record.
3. The list stays fast on slow networks.

## Trade-offs

- Two representations of an order must stay consistent; generate them from one source.
- Sparse fieldsets add query complexity on the server.

## Edge cases

- **Old app versions** calling the list endpoint expect the full shape; version the representation or keep the old one for them.
- **Images** in the list should be requested at display size, as in [Scenario S033](/scenarios/S033).

## Failure recovery

- If the summary and detail disagree, the detail is authoritative and the list refreshes on open.

## Testing strategy

- Measure page size before and after; assert the list page is under the target.
- Assert the list response contains none of the fields the list does not show.

## Interview cross-questions

1. Why is compression not enough? (Answer: the client still downloads, parses and stores data it does not use.)
2. What is a sparse fieldset? (Answer: the client asks for a subset of the fields.)
3. Why a separate list representation? (Answer: a list screen has a different need from a detail screen, and one shape rarely fits both.)
