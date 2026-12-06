import type { OrderStatus, PaymentMethod } from "./types";

const NEXT: Record<OrderStatus, OrderStatus[]> = {
  PENDING_VERIFICATION: ["CONFIRMED", "WAITING_FOR_SHIPMENT", "PAYMENT_REJECTED", "EXPIRED", "CANCELLED"],
  PAYMENT_REJECTED: ["PENDING_VERIFICATION", "EXPIRED", "CANCELLED"],
  CONFIRMED: ["SHIPPED", "CANCELLED"],
  WAITING_FOR_SHIPMENT: ["ARRIVED", "CANCELLED"],
  ARRIVED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
  EXPIRED: [],
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_VERIFICATION: "Awaiting payment check",
  PAYMENT_REJECTED: "Payment rejected – resubmit",
  CONFIRMED: "Confirmed",
  WAITING_FOR_SHIPMENT: "Waiting for China shipment",
  ARRIVED: "Arrived in Bangladesh",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired (unpaid)",
};

export const TERMINAL_STATUSES: OrderStatus[] = ["DELIVERED", "CANCELLED", "EXPIRED"];

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return NEXT[from].includes(to);
}

export function nextStatuses(from: OrderStatus): OrderStatus[] {
  return [...NEXT[from]];
}

export function initialStatus(method: PaymentMethod, _hasPreOrder: boolean): OrderStatus {
  return method === "COD" ? "CONFIRMED" : "PENDING_VERIFICATION";
}

export function statusAfterVerification(hasUnarrivedPreOrder: boolean): OrderStatus {
  return hasUnarrivedPreOrder ? "WAITING_FOR_SHIPMENT" : "CONFIRMED";
}
