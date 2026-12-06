"use client";

import { createContext, useCallback, useContext, useEffect, useReducer, useState } from "react";
import { CART_STORAGE_KEY, cartReducer, type CartAction, type CartItem } from "@/lib/cart";

interface CartContextValue {
  items: CartItem[];
  ready: boolean;
  dispatch: (a: CartAction) => void;
  count: number;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, dispatch] = useReducer(cartReducer, []);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) ?? "[]");
      if (Array.isArray(saved)) dispatch({ type: "replace", items: saved });
    } catch {
      /* corrupted storage: start empty */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  }, [items, ready]);

  const stableDispatch = useCallback((a: CartAction) => dispatch(a), []);
  const count = items.reduce((n, i) => n + i.qty, 0);
  return <CartContext.Provider value={{ items, ready, dispatch: stableDispatch, count }}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
