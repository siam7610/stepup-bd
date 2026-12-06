import { expect, test } from "vitest";
import {
  canTransition, initialStatus, statusAfterVerification, ORDER_STATUS_LABEL, TERMINAL_STATUSES,
} from "@/lib/domain/orderStatus";
import type { OrderStatus } from "@/lib/domain/types";

const allowed: [OrderStatus, OrderStatus[]][] = [
  ["PENDING_VERIFICATION", ["CONFIRMED", "WAITING_FOR_SHIPMENT", "PAYMENT_REJECTED", "EXPIRED", "CANCELLED"]],
  ["PAYMENT_REJECTED", ["PENDING_VERIFICATION", "EXPIRED", "CANCELLED"]],
  ["CONFIRMED", ["SHIPPED", "CANCELLED"]],
  ["WAITING_FOR_SHIPMENT", ["ARRIVED", "CANCELLED"]],
  ["ARRIVED", ["SHIPPED", "CANCELLED"]],
  ["SHIPPED", ["DELIVERED", "CANCELLED"]],
];

test.each(allowed)("%s allows exactly its listed next statuses", (from, tos) => {
  const all = Object.keys(ORDER_STATUS_LABEL) as OrderStatus[];
  for (const to of all) expect(canTransition(from, to)).toBe(tos.includes(to));
});

test("terminal statuses allow nothing", () => {
  expect(TERMINAL_STATUSES).toEqual(["DELIVERED", "CANCELLED", "EXPIRED"]);
  for (const from of TERMINAL_STATUSES) expect(canTransition(from, "CANCELLED")).toBe(false);
});

test("initial status depends on payment method", () => {
  expect(initialStatus("COD", false)).toBe("CONFIRMED");
  expect(initialStatus("BKASH", false)).toBe("PENDING_VERIFICATION");
  expect(initialStatus("NAGAD", true)).toBe("PENDING_VERIFICATION");
});

test("status after verification waits for shipment when pre-order items have not arrived", () => {
  expect(statusAfterVerification(true)).toBe("WAITING_FOR_SHIPMENT");
  expect(statusAfterVerification(false)).toBe("CONFIRMED");
});

test("labels are customer-friendly", () => {
  expect(ORDER_STATUS_LABEL.WAITING_FOR_SHIPMENT).toBe("Waiting for China shipment");
  expect(ORDER_STATUS_LABEL.EXPIRED).toBe("Expired (unpaid)");
});
