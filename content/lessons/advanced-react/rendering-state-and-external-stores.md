---
id: L005
slug: rendering-state-and-external-stores
module: advanced-react
order: 1
day: 4
title: "React rendering, state boundaries and external stores"
summary: "How React decides what to re-render, why context re-renders every consumer, and how to subscribe to a slice of external state with useSyncExternalStore without over-rendering."
difficulty: intermediate
prerequisites: [L002]
tags: [react, rendering, reconciliation, context, state-management, useSyncExternalStore, performance]
related: [L002, L006]
status: drafted
quiz:
  - question: "A parent component re-renders. By default, what happens to its child components that receive no new props?"
    options:
      - "They are skipped automatically."
      - "They re-render too, because React re-renders the whole subtree unless the child is memoised."
      - "They are unmounted and mounted again."
      - "Only the DOM nodes are compared, and no render function runs."
    answer: 1
    explanation: "A render of a component renders its children by default. React.memo lets a child skip rendering when its props are shallowly equal to the previous props. The cost of re-rendering is the function calls and the element tree, not the DOM changes."
  - question: "Why does a context value that is a new object on every render cause performance problems?"
    options:
      - "Context values must be strings."
      - "Every consumer re-renders whenever the provider re-renders, because the value is a new reference."
      - "Context is stored in localStorage."
      - "React throws an error for objects in context."
    answer: 1
    explanation: "Context compares its value by reference. A new object each render notifies all consumers, even those that only read one field. Memoise the value or split the context."
  - question: "What is the main requirement for the selector passed to useSyncExternalStore?"
    options:
      - "It must be async."
      - "It must return a stable value for an unchanged slice, such as a primitive or a cached reference."
      - "It must not read from the store."
      - "It must return the whole state."
    answer: 1
    explanation: "React compares snapshots by Object.is on every check. A selector that creates a new object each call reports a change every time and can cause a render loop."
interview:
  - question: "How does React decide which components to re-render when state changes?"
    level: intermediate
    answer: "A state update schedules a render for the component that owns the state. React calls that component's function, then diffs the returned element tree against the previous one (reconciliation). Children are re-rendered when their parent re-renders, unless they are memoised with React.memo and their props are shallowly equal. Components that consume a context re-render when the context value changes by reference. The DOM is then updated only where the rendered output differs. So the cost of a state change depends on where the state lives, not only on how much changed."
    signal_source: author
    follow_ups:
      - "Why does moving state down the tree often fix a slow re-render?"
      - "What does React.memo not protect against?"
  - question: "Why use useSyncExternalStore instead of storing external state in useState and subscribing in useEffect?"
    level: advanced
    answer: "useSyncExternalStore subscribes during render and reads a snapshot synchronously, so a component never renders a value that is stale relative to the store, and it stays correct under concurrent rendering, where React may render a tree and discard it. With useState and useEffect, the component first renders the old value, then updates after the effect runs, which causes a flash of stale UI and can miss updates between render and subscription. The trade-off is that the selector runs on every check and must be stable."
    signal_source: author
    follow_ups:
      - "What does tearing mean in concurrent React?"
      - "When would you still choose a context over an external store?"
  - question: "A list of 2,000 rows re-renders on every keystroke in a search box. What do you do?"
    level: beginner
    answer: "First, confirm the cause with the React Profiler: identify which components rendered and why. Then move the search input's state into a small component so the list does not re-render, or pass the list as children so it is not recreated. Memoise rows with React.memo and stable callbacks. If the filtered list is expensive, use useDeferredValue so typing stays responsive while the list catches up. Virtualise the list if the DOM itself is large."
    signal_source: author
    follow_ups:
      - "What is the difference between useDeferredValue and debouncing?"
      - "How would you test that the list does not re-render?"
references:
  - title: "Render and Commit"
    source: React
    url: https://react.dev/learn/render-and-commit
    type: official-docs
    difficulty: beginner
    why: "The render and commit phases that the lesson's model is built on."
  - title: "Preserving and Resetting State"
    source: React
    url: https://react.dev/learn/preserving-and-resetting-state
    type: official-docs
    difficulty: intermediate
    why: "How component identity and position decide when state is kept or reset."
  - title: "memo"
    source: React
    url: https://react.dev/reference/react/memo
    type: official-docs
    difficulty: intermediate
    why: "When memoising a component helps, and how shallow prop comparison works."
  - title: "useSyncExternalStore"
    source: React
    url: https://react.dev/reference/react/useSyncExternalStore
    type: official-docs
    difficulty: advanced
    why: "The API used for external stores, including the snapshot stability requirement."
  - title: "useContext"
    source: React
    url: https://react.dev/reference/react/useContext
    type: official-docs
    difficulty: intermediate
    why: "How context values are compared and which consumers re-render."
  - title: "useDeferredValue"
    source: React
    url: https://react.dev/reference/react/useDeferredValue
    type: official-docs
    difficulty: advanced
    why: "Deferring expensive renders so input stays responsive."
  - title: "StrictMode"
    source: React
    url: https://react.dev/reference/react/StrictMode
    type: official-docs
    difficulty: intermediate
    why: "Why development renders run twice and what that reveals about impure code."
  - title: "Server Components"
    source: React
    url: https://react.dev/reference/rsc/server-components
    type: official-docs
    difficulty: advanced
    why: "The model that keeps server-only code out of the client bundle."
  - title: "You Might Not Need an Effect"
    source: React
    url: https://react.dev/learn/you-might-not-need-an-effect
    type: official-docs
    difficulty: intermediate
    why: "Deriving state during render instead of syncing it with effects."
---

## What is it

React is a library for describing user interfaces as a function of state. A component is a function that returns a description of its output. When state changes, React calls the functions that might be affected, compares the new description with the previous one, and applies only the differences to the DOM. The process of comparing descriptions is called reconciliation. The rules that decide which functions run are the subject of this lesson, because they determine how fast a screen updates.

Advanced React work is mostly about boundaries: where state lives, which values change by reference, and which components are allowed to skip work. Most performance problems are a state update that re-renders far more of the tree than the user can see.

## Why does it exist

A UI is a tree, and state changes at a point in that tree. Without a rule for which descendants need to run again, every change would re-render the whole application. React keeps the model simple (a component renders when its state, props or context change) and gives you tools to narrow the scope: colocating state, memoising children, splitting context, and subscribing to external stores by slice.

Concurrent rendering, introduced in React 18 and used by transitions and Suspense, adds another reason for precise rules. React may start a render, pause it, and discard it, so renders must be pure: the same props and state must produce the same output, with no side effects in the render function.

## Prerequisites

- You should know function components, props, `useState` and `useEffect`.
- You should understand references and `Object.is` equality, from [Lesson L002](/learn/js-ts-internals/event-loop-and-async-execution) and JavaScript fundamentals.
- Basic familiarity with the React DevTools Profiler helps for the debugging section.

## How it works internally

**Render and commit.** React works in two phases. In the render phase, it calls component functions and builds a new tree of elements without touching the DOM. In the commit phase, it applies the differences to the DOM and runs layout effects and effects. The [React documentation on rendering and committing](https://react.dev/learn/render-and-commit) describes this sequence. Because the render phase may run more than once or be discarded, it must not mutate external state.

**What triggers a render.** A state update in a component, a change in props from its parent, or a change in a context value it reads. A re-render of a parent re-renders its children unless the child is wrapped in `React.memo` and its props are shallowly equal to the previous ones.

**State position.** React keeps state for each component instance at a position in the tree. Moving state up shares it between more components, so more renders happen when it changes. Moving state down, into the smallest component that needs it, limits the work to that subtree.

**Context.** A context provider holds a value, and every component that calls `useContext` for that context is subscribed to it. Context compares values with `Object.is`. A provider whose value is an object literal created during render gives every consumer a new reference on each render of the provider.

**External stores and snapshots.** `useSyncExternalStore(subscribe, getSnapshot)` asks React to subscribe to a store and read a snapshot during render. React compares the snapshot on every check, and re-renders the component when it changes. Because the read happens during render, concurrent renders do not show two different values for the same store in one frame, a problem called tearing.

**Transitions and deferred values.** `useTransition` marks a state update as non-urgent, so React can keep the current UI responsive and render the new UI in the background. `useDeferredValue` gives a value that lags behind the urgent one, which lets a fast input update first and an expensive list follow.

## Step-by-step execution flow

Take a page with a search box and a list of 2,000 products. The user types one letter.

1. The `onChange` handler calls `setQuery` in the component that owns the query state.
2. React schedules a render for that component. If the state lives in the page component, the whole page is re-rendered.
3. Without memoisation, every product row is re-rendered, even though most props are unchanged.
4. React diffs the element tree. Only the rows whose text changed produce DOM updates.
5. With the state moved into a small search component, step 2 renders only the search box, and the list receives its filtered result as a prop. If the list is memoised and its props are unchanged, step 3 is skipped entirely.

## Architecture

```mermaid
flowchart TD
  S[External store: createStore] -->|subscribe + snapshot| H[useStoreSelector]
  H --> C1[Count component: selects count]
  H --> C2[Theme component: selects theme]
  S -->|set theme| N[Notify listeners]
  N -.->|count snapshot unchanged: no render| C1
  N -->|theme snapshot changed: render| C2
```

Each component reads only the slice it selects. A change to `theme` notifies both subscriptions, but the `count` component compares its snapshot, finds no change, and skips rendering.

## Real-world analogy

A newsroom with a shared wire feed. A desk editor who only covers sports does not need to stop work for every weather bulletin. If every editor is interrupted by every bulletin, the newsroom spends its time on interruptions. Selectors are the subscriptions each editor sets up: "tell me only when the sports score changes." Context is the public address system: everyone hears every announcement, whether it concerns them or not.

## Practical example

The store below comes from `src/lib/store.ts` in this project. It is a small external store with a `set` that skips notifications when nothing changed, and a hook that subscribes to one selected slice.

```ts
export function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(update: (current: T) => T) {
      const next = update(state);
      if (Object.is(next, state)) return;
      state = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

export function useStoreSelector<T, S>(store: Store<T>, selector: (state: T) => S): S {
  return useSyncExternalStore(store.subscribe, () => selector(store.get()));
}
```

A component that reads only `count` calls `useStoreSelector(store, (s) => s.count)`. The project's test `tests/store.test.tsx` checks the behaviour: an update to `theme` does not re-render the `count` component, and an update to `count` does.

## Production-level code examples

Splitting a context by change frequency is often the simplest fix for a re-rendering problem. This example keeps a rarely changing value (the signed-in user) apart from a frequently changing one (the cart), so cart updates do not re-render every component that reads the user.

```tsx
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

// Simplified. The project's version is src/components/AppProviders.tsx, and
// tests/providers.test.tsx checks that each hook throws outside its provider.
type User = { id: string; name: string };
type Cart = { items: number };

const UserContext = createContext<User | null>(null);
const CartContext = createContext<{ cart: Cart; addItem: () => void } | null>(null);

export function AppProviders({ user, children }: { user: User; children: ReactNode }) {
  const [cart, setCart] = useState<Cart>({ items: 0 });
  // Memoised: the value changes only when the cart changes, not on every provider render.
  const cartValue = useMemo(
    () => ({ cart, addItem: () => setCart((c) => ({ items: c.items + 1 })) }),
    [cart],
  );
  return (
    <UserContext.Provider value={user}>
      <CartContext.Provider value={cartValue}>{children}</CartContext.Provider>
    </UserContext.Provider>
  );
}

export function useUser(): User {
  const user = useContext(UserContext);
  if (!user) throw new Error('useUser must be used inside AppProviders');
  return user;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart must be used inside AppProviders');
  return value;
}
```

The `addItem` function uses a functional update, so it does not capture a stale `cart`. The user context value is the `user` prop, which is a stable reference from the parent, so components that read only the user do not re-render when items are added.

## Trade-offs

- **Context versus external store.** Context is built in and works well for values that change rarely, such as a theme or a locale. For frequently changing state, an external store with selectors avoids re-rendering unrelated readers.
- **React.memo versus restructuring.** Memoising a child is one line, but it adds a comparison on every render and only works if props are stable. Moving state down often removes the need to memoise at all.
- **useDeferredValue versus debouncing.** A deferred value keeps the latest input, and React decides when to catch up. A debounce delays the input itself. Deferring suits rendering cost; debouncing suits network requests.
- **Fine-grained subscriptions versus simplicity.** Selectors add a level of indirection. For a small app, a single `useState` near its users is simpler and fast enough.

## Performance implications

- Re-rendering is usually cheap. The expensive part is large trees and expensive child work, such as computing a filtered list or formatting dates for thousands of rows.
- A new object or function passed as a prop defeats `React.memo`. Use `useMemo` and `useCallback` for values that reach memoised children, not everywhere.
- `useSyncExternalStore` compares snapshots on every store change. A selector that does expensive work runs for every subscriber on every change. Keep selectors cheap.
- Measure before optimising. The React Profiler records each commit and the reason for each render. The [React reference for memo](https://react.dev/reference/react/memo) documents when memoisation helps.

## Security considerations

- Context and stores are in memory on the client. They are not a secure place to keep secrets. Anything in a context can be read by any script on the page.
- Server-rendered state can leak into the HTML sent to the browser. Do not place another user's data in a context during server rendering.
- Keep server-only code out of client components. The React Server Components model (see the [Server Components reference](https://react.dev/reference/rsc/server-components)) keeps such code on the server by design.

## Scalability considerations

- A large application benefits from one store per domain (cart, session, catalogue) rather than one global object. Each domain subscribes to its own slices.
- Server state (data fetched from an API) has different needs from client state (UI toggles). Caching libraries such as TanStack Query handle the first kind, so you need fewer global stores.
- Code-split large routes so that the cost of rendering them is paid only when the user navigates there.

## Common mistakes

- **Putting every piece of state at the top of the app.** Each change re-renders the whole tree.
- **Passing an object literal as a context value.** Every provider render notifies every consumer.
- **Using `useEffect` to sync props into state.** It causes an extra render and a flash of stale UI. Derive the value during render instead.
- **Memoising everything.** Memoisation has a cost, and it does nothing when props change on every render.
- **Writing a selector that returns a new object.** With `useSyncExternalStore`, it makes React see a change every time.
- **Side effects in render.** A render may run twice in development (Strict Mode) and may be discarded under concurrent rendering.

## Edge cases and failure scenarios

- **Stale closures in callbacks.** A callback created in an old render can read old state. Use functional updates (`setState(prev => ...)`) or refs for values read inside long-lived callbacks.
- **Tearing in concurrent rendering.** Reading an external mutable value in render without `useSyncExternalStore` can show two values in one frame. Use the hook for any external store.
- **Infinite render loops.** Calling `setState` during render, or an effect that sets state it depends on, loops forever. React reports this as "Too many re-renders".
- **Keys that change on every render.** A list item key built from an index or a random value remounts items on every render and loses their state. Use a stable identifier.
- **Store updated before subscription.** If a store changes between render and effect, a `useState` plus `useEffect` pattern can miss the change. `useSyncExternalStore` checks for this and re-renders.

## Debugging and troubleshooting

1. **Open the React Profiler.** Record an interaction, then look at the "Why did this render?" setting. It names the changed prop, state or context.
2. **Count renders in a test.** A small test that counts renders, as in `tests/store.test.tsx`, catches regressions in CI.
3. **Check Strict Mode warnings.** Development double-invokes renders and effects to expose impure code. Fix the warning rather than disabling Strict Mode.
4. **Inspect context values.** If many components re-render together, log the context value's identity on each provider render. A new reference each time is the cause.
5. **Find the owning state.** Move the state down until the re-render count drops, then stop.

## Best practices

- Keep state as close as possible to the components that use it.
- Split contexts by change frequency and memoise their values.
- Use `useSyncExternalStore` for any state that lives outside React.
- Derive values during render rather than syncing them with effects.
- Use stable keys, and memoise only the components the profiler shows as expensive.
- Test the behaviour you care about (render counts, visible output), not implementation details.

## Frequently asked questions

**Does React re-render the DOM when state changes?** It re-runs component functions and diffs the output. It updates the DOM only where the output differs.

**Is React.memo always worth it?** No. It helps when a child renders often with the same props and is expensive. Otherwise it is extra work on every render.

**Should I use Redux, Zustand or context?** Use the smallest tool that meets the need. Context suits rarely changing values; an external store with selectors suits frequent changes shared across the app; server-state libraries suit data from an API.

**What does Strict Mode do in development?** It runs renders and effects twice to find impure code. It does not change production behaviour.

## Interview questions

**Q: How does React decide which components re-render when state changes?**
The component that owns the state re-renders, then its children re-render unless they are memoised and their props are shallowly equal. Context consumers re-render when the context value changes by reference. The DOM changes only where output differs.

**Q: Why use useSyncExternalStore instead of useState with useEffect for external state?**
It reads the snapshot during render and subscribes safely, so the UI never shows a value that is stale relative to the store. With `useState` and `useEffect`, the first render can show old data, and concurrent rendering can show inconsistent values across components.

**Q: A list of 2,000 rows re-renders on every keystroke. What do you do?**
Profile first. Move the input's state into a small component, memoise the rows with stable callbacks, and use `useDeferredValue` if filtering is expensive. Virtualise the list if the DOM is large.

## Practical assignment

1. Build a page with a search input and 2,000 generated rows. Use the React Profiler to record a keystroke and note how many rows render. Then move the input state into its own component and record again.
2. Add `React.memo` to the row component and note the change. Then pass an inline callback to each row and explain why the memo stops working.
3. Write a store with three slices and two components that each select one slice. Write a test that proves an update to one slice renders only the matching component. The project's `tests/store.test.tsx` is a starting point.
4. Refactor a context whose value is an object literal into two contexts, and count renders before and after with a test.

## Revision notes

- Render phase builds the element tree; commit phase updates the DOM. Renders must be pure.
- A parent's render re-renders its children unless they are memoised with stable props.
- Move state down to limit the re-render scope.
- Context compares by reference: memoise values and split contexts by change frequency.
- `useSyncExternalStore` prevents tearing; its selector must return stable values.
- `useDeferredValue` keeps input responsive; virtualise very large lists.
- Measure with the Profiler and test render counts.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
