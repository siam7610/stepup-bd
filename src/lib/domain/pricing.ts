import { ceilPercent } from "./money";
import type { DeliveryZone, LineKind, PaymentMethod } from "./types";

export const MAX_QTY = 20;

export interface PricingLine {
  unitPrice: number;
  qty: number;
  kind: LineKind;
  advancePercent: number;
}
export interface PricingInput {
  lines: PricingLine[];
  zone: DeliveryZone;
  method: PaymentMethod;
  fees: Record<DeliveryZone, number>;
}
export interface PricingResult {
  subtotal: number;
  deliveryFee: number;
  total: number;
  lineAdvances: number[];
  payNow: number;
  payOnDelivery: number;
  hasPreOrder: boolean;
}
export type PricingErrorCode = "EMPTY_CART" | "ADVANCE_REQUIRES_ONLINE_PAYMENT" | "INVALID_QTY";

export class PricingError extends Error {
  constructor(public code: PricingErrorCode) {
    super(code);
    this.name = "PricingError";
  }
}

/**
 * Pricing rules (spec 10a):
 * - in-stock only + COD: nothing now
 * - in-stock only + bKash/Nagad: subtotal + delivery now
 * - any pre-order: bKash/Nagad required; pay the per-line advance (rounded up) now,
 *   everything else (in-stock lines, delivery) on delivery
 */
export function computeOrderPricing(input: PricingInput): PricingResult {
  const { lines, zone, method, fees } = input;
  if (lines.length === 0) throw new PricingError("EMPTY_CART");
  for (const l of lines) {
    if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > MAX_QTY) throw new PricingError("INVALID_QTY");
  }
  const hasPreOrder = lines.some((l) => l.kind === "PRE_ORDER");
  if (hasPreOrder && method === "COD") throw new PricingError("ADVANCE_REQUIRES_ONLINE_PAYMENT");

  const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.qty, 0);
  const deliveryFee = fees[zone];
  const total = subtotal + deliveryFee;
  const lineAdvances = lines.map((l) =>
    l.kind === "PRE_ORDER" ? ceilPercent(l.unitPrice * l.qty, l.advancePercent) : 0,
  );

  let payNow: number;
  if (hasPreOrder) payNow = lineAdvances.reduce((a, b) => a + b, 0);
  else payNow = method === "COD" ? 0 : total;

  return { subtotal, deliveryFee, total, lineAdvances, payNow, payOnDelivery: total - payNow, hasPreOrder };
}
