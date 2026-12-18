---
id: S108
title: "An infinite scroll shows the same product twice when new items are added while the user is scrolling"
difficulty: intermediate
module: react-native
scale_assumptions: "Hypothetical: a product feed sorted by newest first; about 200 new products an hour; pages of 20 items loaded with offset pagination. Numbers are for this exercise."
status: drafted
---

## Problem

As new products arrive at the top of the feed, offset pages shift down. A product on the boundary between two pages appears twice, and the user sees it repeated while scrolling.

## Constraints

- Each product must appear at most once in a scroll session.
- New items must still be reachable.
- Scrolling must stay smooth as the list grows.

## Naive approach

Append each new page to the list.

## Why it fails

Offset pagination identifies a position, not an item. When items are inserted before the offset, the next page repeats the last item of the previous page.

## Possible solutions

1. **Keyset cursor pagination** on the sort key and ID, so each page starts after a known item, not a position ([Scenario S013](/scenarios/S013)).
2. **Deduplicate by ID** when merging pages on the client, keeping the first occurrence.
3. **Snapshot the feed** at the start of the session, so new items appear only when the user asks to refresh.

Use option 1 for the server and option 2 as a client safeguard. Option 3 is a good product choice for feeds the user is reading.

## Recommended architecture

- API returns a cursor for the last item in each page.
- Client merges pages by ID and keeps a "new items" banner for arrivals at the top.
- The list is virtualised, as in [Scenario S033](/scenarios/S033).

## Execution flow

1. The first page loads with a cursor pointing after product 20.
2. New products arrive at the top; the cursor still points to product 20, so the next page does not repeat anything.
3. The banner offers to show the new items at the top.

## Trade-offs

- Cursor pagination cannot jump to an arbitrary page; most feeds do not need that.
- A banner adds a step, but avoids items jumping while the user reads.

## Edge cases

- **Items removed** between pages leave no gap, because the cursor is an item, not a position.
- **Items with the same sort value** need the ID as a tiebreaker.

## Failure recovery

- If a cursor becomes invalid, the client reloads the top of the feed and explains why.

## Testing strategy

- Insert items between page requests; assert no duplicate IDs across the session.
- Assert the banner appears when new items exist and the list does not reorder under the user.

## Interview cross-questions

1. Why do offsets duplicate items? (Answer: an insert above the offset shifts every later item down by one.)
2. What does the banner avoid? (Answer: items moving while the user is reading them.)
3. Why keep the ID in the cursor? (Answer: the sort value alone may not be unique.)
