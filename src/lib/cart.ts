import { MAX_QTY } from "@/lib/domain/pricing";
import type { LineKind } from "@/lib/domain/types";

export const CART_STORAGE_KEY = "stepup-cart-v1";

export interface CartItem {
  variantId: string;
  productSlug: string;
  name: string;
  variantLabel: string;
  image: string;
  unitPrice: number;
  qty: number;
  kind: LineKind;
  advancePercent: number;
}

export type CartAction =
  | { type: "add"; item: CartItem }
  | { type: "setQty"; variantId: string; qty: number }
  | { type: "remove"; variantId: string }
  | { type: "clear" }
  | { type: "replace"; items: CartItem[] };

const clampQty = (q: number) => Math.min(MAX_QTY, Math.max(0, Math.floor(q)));

export function cartReducer(items: CartItem[], action: CartAction): CartItem[] {
  switch (action.type) {
    case "add": {
      const existing = items.find((i) => i.variantId === action.item.variantId);
      if (!existing) return [...items, { ...action.item, qty: Math.max(1, clampQty(action.item.qty)) }];
      return items.map((i) =>
        i.variantId === action.item.variantId ? { ...action.item, qty: clampQty(i.qty + action.item.qty) } : i,
      );
    }
    case "setQty": {
      const qty = clampQty(action.qty);
      if (qty === 0) return items.filter((i) => i.variantId !== action.variantId);
      return items.map((i) => (i.variantId === action.variantId ? { ...i, qty } : i));
    }
    case "remove":
      return items.filter((i) => i.variantId !== action.variantId);
    case "clear":
      return [];
    case "replace":
      return action.items;
  }
}
