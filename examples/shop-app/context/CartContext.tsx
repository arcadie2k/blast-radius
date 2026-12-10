import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Product } from "@/lib/api";
import { loadJSON, saveJSON } from "@/lib/storage";

export interface CartLine {
  product: Product;
  qty: number;
}

interface CartValue {
  lines: CartLine[];
  add: (product: Product) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  useEffect(() => {
    loadJSON<CartLine[]>("cart", []).then(setLines);
  }, []);
  useEffect(() => {
    saveJSON("cart", lines);
  }, [lines]);

  const add = (product: Product) =>
    setLines((prev) => {
      const hit = prev.find((l) => l.product.id === product.id);
      return hit
        ? prev.map((l) => (l === hit ? { ...l, qty: l.qty + 1 } : l))
        : [...prev, { product, qty: 1 }];
    });
  const remove = (productId: string) => setLines((prev) => prev.filter((l) => l.product.id !== productId));
  const clear = () => setLines([]);

  return <CartContext.Provider value={{ lines, add, remove, clear }}>{children}</CartContext.Provider>;
}

export function useCartContext(): CartValue {
  const value = useContext(CartContext);
  if (!value) throw new Error("useCartContext outside CartProvider");
  return value;
}
