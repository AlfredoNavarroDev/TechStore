"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

interface CartCountContextValue {
  count: number;
  setCount: (count: number) => void;
}

const CartCountContext = createContext<CartCountContextValue | null>(null);

export function CartCountProvider({ children }: { children: ReactNode }) {
  const [count, setCount] = useState(0);
  return (
    <CartCountContext.Provider value={{ count, setCount }}>
      {children}
    </CartCountContext.Provider>
  );
}

export function useCartCount(): CartCountContextValue {
  const ctx = useContext(CartCountContext);
  if (!ctx) {
    throw new Error("useCartCount must be used within a CartCountProvider");
  }
  return ctx;
}
