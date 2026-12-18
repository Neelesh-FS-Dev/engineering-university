---
id: S031
title: "Typing in a search box makes a 2,000-row list stutter"
difficulty: intermediate
module: advanced-react
scale_assumptions: "Hypothetical: a dashboard table with 2,000 rows; each row component costs about 0.5 ms to render; users type at 6 characters per second. Numbers are for this exercise."
status: drafted
---

## Problem

Typing in a filter box makes the page stutter. Profiling shows the whole table re-renders on every keystroke, even though the rows do not change.

## Constraints

- The input must stay responsive while the table updates.
- The filtered result must be correct.
- Solutions should not hide real bugs with memoisation everywhere.

## Naive approach

Keep the query in state at the top of the component and map the filtered rows inside the render.

## Why it fails

Each keystroke updates state in the parent, so the parent and all its children render again. Each row costs 0.5 ms, so 2,000 rows cost one second of work per keystroke.

## Possible solutions

1. **Memoise the row component** with `React.memo` and stable props. Rows then skip rendering when their own props are unchanged. Stable props need stable callbacks, so use `useCallback` where needed.
2. **Defer the expensive update** with `useDeferredValue` or `useTransition`, so the input updates first and the list follows. The [React reference for useDeferredValue](https://react.dev/reference/react/useDeferredValue) describes the behaviour.
3. **Virtualise the list** so only visible rows render.

Use option 3 for long lists, option 1 for rows that are costly, and option 2 to keep typing responsive. Measure before adding any of them.

## Recommended architecture

- Input bound to local state; the filtered query derived with `useDeferredValue`.
- Virtualised rows, each memoised on its data object.

## Execution flow

1. A keystroke updates the input immediately.
2. The deferred query lags one render behind, so the list update is not urgent.
3. Only the visible rows render.

## Trade-offs

- Deferred updates show results slightly later; a loading hint may help.
- Virtualisation complicates keyboard navigation and find-in-page.

## Edge cases

- **Filter that produces 0 rows** must render an empty state, not a stale list.
- **Rows with inline handlers** defeat `React.memo` unless handlers are stable.

## Failure recovery

- If a regression reappears, the profiler shows which component re-rendered and why.

## Testing strategy

- A render-count test: typing one character re-renders only the visible rows.
- A test that the filtered list is correct for a set of queries.

## Interview cross-questions

1. Why does memo not help when props change every render? (Answer: the shallow comparison fails, so the component renders anyway.)
2. What is the difference between `useDeferredValue` and debouncing? (Answer: deferral lets React interrupt the work for urgent updates; debouncing delays the input by a fixed time.)
3. When is virtualisation worth it? (Answer: when the number of rendered nodes, not the logic, is the cost.)
