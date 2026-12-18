// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { createStore, useStoreSelector } from '@/lib/store';

type State = { count: number; theme: 'light' | 'dark' };

describe('useStoreSelector', () => {
  it('does not re-render a component when an unrelated slice changes', async () => {
    const store = createStore<State>({ count: 0, theme: 'light' });
    let countRenders = 0;

    function Count() {
      countRenders++;
      const count = useStoreSelector(store, (s) => s.count);
      return <p>count {count}</p>;
    }

    render(<Count />);
    expect(screen.getByText('count 0')).toBeTruthy();
    const before = countRenders;

    act(() => store.set((s) => ({ ...s, theme: 'dark' })));
    expect(countRenders).toBe(before); // theme changed; count did not

    act(() => store.set((s) => ({ ...s, count: 5 })));
    expect(screen.getByText('count 5')).toBeTruthy();
    expect(countRenders).toBe(before + 1);
  });

  it('skips notifications when the update returns the same state', () => {
    const store = createStore<State>({ count: 1, theme: 'light' });
    let notified = 0;
    const unsubscribe = store.subscribe(() => notified++);
    store.set((s) => s);
    expect(notified).toBe(0);
    unsubscribe();
    store.set((s) => ({ ...s, count: 2 }));
    expect(notified).toBe(0); // unsubscribed listeners are not called
  });
});
