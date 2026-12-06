export interface PreOrderLine {
  lineId: string;
  orderId: string;
  variantId: string;
  qty: number;
  orderedAt: Date;
}
export interface AllocationResult {
  filled: string[];
  unfilled: string[];
  leftover: Record<string, number>;
}

/** First come, first served. Whole lines only; a line that doesn't fit is skipped. */
export function allocateArrival(received: Record<string, number>, lines: PreOrderLine[]): AllocationResult {
  const remaining: Record<string, number> = { ...received };
  const sorted = [...lines].sort(
    (a, b) => a.orderedAt.getTime() - b.orderedAt.getTime() || a.lineId.localeCompare(b.lineId),
  );
  const filled: string[] = [];
  const unfilled: string[] = [];
  for (const l of sorted) {
    const left = remaining[l.variantId] ?? 0;
    if (left >= l.qty) {
      remaining[l.variantId] = left - l.qty;
      filled.push(l.lineId);
    } else {
      unfilled.push(l.lineId);
    }
  }
  const leftover: Record<string, number> = {};
  for (const id of Object.keys(received)) leftover[id] = remaining[id];
  return { filled, unfilled, leftover };
}
