import { useSyncExternalStore } from 'react';

/**
 * A minimal external store. Components subscribe to a selected slice, so a change elsewhere in the
 * state does not re-render them. The selector must return a stable value (a primitive, or a
 * reference that only changes when the slice changes); a selector that builds a new object on every
 * call makes useSyncExternalStore re-render forever.
 */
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
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type Store<T> = ReturnType<typeof createStore<T>>;

export function useStoreSelector<T, S>(store: Store<T>, selector: (state: T) => S): S {
  return useSyncExternalStore(store.subscribe, () => selector(store.get()));
}
