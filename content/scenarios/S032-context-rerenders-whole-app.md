---
id: S032
title: "Adding one item to the cart re-renders the header, the sidebar and the product grid"
difficulty: intermediate
module: advanced-react
scale_assumptions: "Hypothetical: a store page with a header, sidebar, 120 product cards and a cart badge; all read a single context object that holds user, cart and theme. Numbers are for this exercise."
status: drafted
---

## Problem

Clicking Add to cart updates the cart badge, but profiling shows the header, the sidebar and every product card re-render. The app feels slow on mid-range phones.

## Constraints

- Consumers should update only when the data they read changes.
- The cart and the user must stay consistent.

## Naive approach

A single `AppContext` holding `{ user, cart, theme, addToCart }`, with a provider value object created inline.

## Why it fails

A context provider re-renders every consumer whenever its value changes identity. The value is a new object on each render, and it includes the cart, so a cart change updates every component that reads any part of the context.

## Possible solutions

1. **Split contexts** by change rate: a user context, a cart context and a theme context. Consumers subscribe only to the one they need. The split in `src/components/AppProviders.tsx` follows this pattern.
2. **Memoise the provider value** with `useMemo`, so the identity changes only when a field changes.
3. **External store with selectors** (`useSyncExternalStore`), so each component selects the slice it reads. Lesson L005 implements this.

Use option 1 for a few stable values and option 3 for frequently changing state. Option 2 is necessary in all cases.

## Recommended architecture

- Cart state in an external store with a selector for the badge count.
- User and theme in separate contexts with memoised values.
- Product cards receive the data they display as props and are memoised.

## Execution flow

1. Add to cart updates the store.
2. Only components whose selected slice changed render: the badge.
3. Product cards do not re-render, because they do not subscribe to the cart.

## Trade-offs

- More contexts or stores means more providers to understand.
- A selector that returns a new object each time causes re-renders; select primitives or stable references.

## Edge cases

- **Actions passed through context** must be stable, or memoised children re-render.
- **Initial render order** when a store is created on the server; create it per request.

## Failure recovery

- Use the React profiler's "why did this render" option to find the context that changed.

## Testing strategy

- Render-count tests with the cart context changed: header and grid counts stay at one.
- A test that the badge updates with the correct count after several adds.

## Interview cross-questions

1. Why does a context change re-render every consumer? (Answer: consumers are notified whenever the provider value's identity changes.)
2. How do selectors help? (Answer: a component re-renders only when the selected result changes.)
3. Why is memoising the value needed? (Answer: an inline object is a new identity on every render of the provider.)
