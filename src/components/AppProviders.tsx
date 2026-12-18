'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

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
