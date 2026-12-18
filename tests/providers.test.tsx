// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AppProviders, useCart, useUser } from '@/components/AppProviders';

describe('split contexts', () => {
  it('does not re-render user readers when the cart changes', () => {
    let userRenders = 0;
    let cartRenders = 0;

    function UserLabel() {
      userRenders++;
      return <p>user {useUser().name}</p>;
    }
    function CartCount() {
      cartRenders++;
      const { cart, addItem } = useCart();
      return <button onClick={addItem}>items {cart.items}</button>;
    }

    render(
      <AppProviders user={{ id: '1', name: 'Asha' }}>
        <UserLabel />
        <CartCount />
      </AppProviders>,
    );

    const userBefore = userRenders;
    const cartBefore = cartRenders;
    fireEvent.click(screen.getByRole('button', { name: 'items 0' }));
    expect(screen.getByRole('button', { name: 'items 1' })).toBeTruthy();
    expect(cartRenders).toBeGreaterThan(cartBefore); // cart reader updated
    expect(userRenders).toBe(userBefore); // user reader did not re-render
  });

  it('throws a clear error outside the provider', () => {
    function Bad() {
      useUser();
      return null;
    }
    const original = console.error;
    console.error = () => {}; // React logs the caught error; keep the test output quiet
    try {
      expect(() => render(<Bad />)).toThrow('useUser must be used inside AppProviders');
    } finally {
      console.error = original;
    }
  });
});
