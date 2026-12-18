---
id: S033
title: "A React Native order list of 50,000 items drops frames and runs out of memory"
difficulty: advanced
module: react-native
scale_assumptions: "Hypothetical: an order history list loads 50,000 items in one response; mid-range Android devices with 3 GB RAM; each item renders an image and three text fields. Numbers are for this exercise."
status: drafted
---

## Problem

Opening the order history on Android stutters, and on some devices the app is killed by the operating system. The list renders all items with a plain map inside a scroll view.

## Constraints

- Scrolling must stay near 60 frames per second.
- Memory must stay bounded no matter how many orders a customer has.
- The data must still be fully available for search.

## Naive approach

Load all items and render them with `ScrollView` and `map`.

## Why it fails

A scroll view renders every child at once. Fifty thousand rows and images exhaust memory and block the JavaScript thread while laying them out.

## Possible solutions

1. **Virtualised list** (`FlatList`, or a list library such as FlashList) that renders only the rows near the viewport and recycles their views. The [FlatList documentation](https://reactnative.dev/docs/flatlist) lists the tuning props, and the [FlashList documentation](https://shopify.github.io/flash-list/) describes cell recycling.
2. **Pagination** with cursors, loading more when the user nears the end, so the client holds a window of items.
3. **Stable item keys and memoised rows**, so updates do not re-render the whole visible set.

Use options 1 and 2 together. Option 3 keeps scrolling smooth once the list is virtualised.

## Recommended architecture

- Cursor-based pages from the API ([Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting)).
- A virtualised list with `onEndReached` loading the next page.
- Images loaded at a size suitable for the row, with a cache.

## Execution flow

1. The first page of 50 orders renders.
2. Scrolling near the end requests the next page.
3. Rows scrolled out of view are recycled, so memory stays flat.

## Trade-offs

- Pagination makes "jump to the oldest order" harder; offer search instead.
- Recycled cells need resetting between items; a library handles this but bugs appear if rows hold local state.

## Edge cases

- **Search across all orders** must query the server, not filter the loaded window.
- **Images that are very large** should be requested at display size.

## Failure recovery

- If a page fails to load, show a retry row at the end of the list rather than blocking the screen.

## Testing strategy

- Profile scroll on a mid-range device in release mode, not the debug build.
- Assert memory stays flat after scrolling through 5,000 items.

## Interview cross-questions

1. Why is a plain `ScrollView` wrong for this list? (Answer: it renders every child at once.)
2. What does `onEndReached` do? (Answer: it triggers the next page request near the bottom.)
3. Why profile in release mode? (Answer: debug builds add overhead that hides real performance.)
