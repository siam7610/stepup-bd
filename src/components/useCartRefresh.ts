"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { refreshCartAction } from "@/app/(store)/actions";
import { useCart } from "./CartProvider";

/** Re-reads prices and availability from the server once the cart has loaded. */
export function useCartRefresh(): { checking: boolean; notice: string | null; recheck: () => void } {
  const { items, ready, dispatch } = useCart();
  const [checking, setChecking] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const done = useRef(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    if (!items.length) { setChecking(false); return; }
    refreshCartAction(items.map((i) => i.variantId))
      .then((info) => {
        const changes: string[] = [];
        const next = items.flatMap((i) => {
          const v = info[i.variantId];
          if (!v || !v.available) { changes.push(`${i.name} (${i.variantLabel}) is no longer available and was removed`); return []; }
          if (v.unitPrice !== i.unitPrice) changes.push(`${i.name} price changed to ৳${v.unitPrice.toLocaleString("en-US")}`);
          if (v.kind !== i.kind) changes.push(`${i.name} is now ${v.kind === "IN_STOCK" ? "in stock" : "a pre-order"}`);
          return [{ ...i, ...v, qty: i.qty, productSlug: v.slug }];
        });
        dispatch({ type: "replace", items: next.map(({ slug: _s, available: _a, ...rest }) => rest) });
        if (changes.length) setNotice(changes.join(". ") + ".");
      })
      .catch(() => {})
      .finally(() => setChecking(false));
  }, [ready, items, dispatch, round]);

  /** Fetch prices again, e.g. after the server refused an order because they changed. */
  const recheck = useCallback(() => {
    done.current = false;
    setChecking(true);
    setRound((r) => r + 1);
  }, []);

  return { checking, notice, recheck };
}
