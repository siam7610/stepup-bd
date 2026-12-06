import { describe, expect, test } from "vitest";
import { computeOrderPricing, PricingError, type PricingLine } from "@/lib/domain/pricing";

const fees = { CHANDPUR: 60, INSIDE_DHAKA: 80, OUTSIDE_DHAKA: 130 };
const tee: PricingLine = { unitPrice: 650, qty: 2, kind: "IN_STOCK", advancePercent: 30 };

describe("computeOrderPricing", () => {
  test("in-stock COD pays everything on delivery", () => {
    expect(computeOrderPricing({ lines: [tee], zone: "CHANDPUR", method: "COD", fees })).toEqual({
      subtotal: 1300, deliveryFee: 60, total: 1360, lineAdvances: [0],
      payNow: 0, payOnDelivery: 1360, hasPreOrder: false,
    });
  });

  test("in-stock online payment pays subtotal plus delivery now", () => {
    const r = computeOrderPricing({ lines: [tee], zone: "CHANDPUR", method: "BKASH", fees });
    expect(r.payNow).toBe(1360);
    expect(r.payOnDelivery).toBe(0);
  });

  test("mixed cart pays only pre-order advances now", () => {
    const r = computeOrderPricing({
      lines: [
        { unitPrice: 2450, qty: 1, kind: "PRE_ORDER", advancePercent: 30 },
        { unitPrice: 18999, qty: 1, kind: "PRE_ORDER", advancePercent: 50 },
        tee,
      ],
      zone: "OUTSIDE_DHAKA", method: "NAGAD", fees,
    });
    expect(r).toEqual({
      subtotal: 22749, deliveryFee: 130, total: 22879, lineAdvances: [735, 9500, 0],
      payNow: 10235, payOnDelivery: 12644, hasPreOrder: true,
    });
  });

  test("rounds advance up per line, not on the total", () => {
    const line: PricingLine = { unitPrice: 999, qty: 1, kind: "PRE_ORDER", advancePercent: 30 };
    const r = computeOrderPricing({ lines: [line, line], zone: "CHANDPUR", method: "BKASH", fees });
    expect(r.payNow).toBe(600);
  });

  test("pre-order with COD is refused", () => {
    expect(() =>
      computeOrderPricing({
        lines: [{ unitPrice: 999, qty: 1, kind: "PRE_ORDER", advancePercent: 30 }],
        zone: "CHANDPUR", method: "COD", fees,
      }),
    ).toThrow(expect.objectContaining({ code: "ADVANCE_REQUIRES_ONLINE_PAYMENT" }));
  });

  test("empty cart is refused", () => {
    expect(() => computeOrderPricing({ lines: [], zone: "CHANDPUR", method: "COD", fees })).toThrow(PricingError);
  });

  test.each([0, 21, 1.5])("quantity %s is refused", (qty) => {
    expect(() =>
      computeOrderPricing({ lines: [{ ...tee, qty }], zone: "CHANDPUR", method: "COD", fees }),
    ).toThrow(expect.objectContaining({ code: "INVALID_QTY" }));
  });
});
