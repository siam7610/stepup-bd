import { expect, test } from "vitest";
import { allocateArrival, type PreOrderLine } from "@/lib/domain/allocation";

const t = (n: number) => new Date(Date.UTC(2027, 0, n));
const line = (lineId: string, variantId: string, qty: number, day: number): PreOrderLine => ({
  lineId, orderId: `o-${lineId}`, variantId, qty, orderedAt: t(day),
});

test("fills earliest orders first and reports leftover", () => {
  expect(allocateArrival({ v1: 10 }, [line("A", "v1", 4, 1), line("B", "v1", 5, 2), line("C", "v1", 3, 3)])).toEqual({
    filled: ["A", "B"], unfilled: ["C"], leftover: { v1: 1 },
  });
});

test("a line that does not fit is skipped and later smaller lines can still fill", () => {
  expect(allocateArrival({ v1: 10 }, [line("A", "v1", 8, 1), line("B", "v1", 5, 2), line("C", "v1", 2, 3)])).toEqual({
    filled: ["A", "C"], unfilled: ["B"], leftover: { v1: 0 },
  });
});

test("no pre-orders leaves everything as stock", () => {
  expect(allocateArrival({ v1: 20 }, [])).toEqual({ filled: [], unfilled: [], leftover: { v1: 20 } });
});

test("a variant that did not arrive leaves its lines unfilled", () => {
  const r = allocateArrival({ v1: 5 }, [line("A", "v2", 1, 1)]);
  expect(r.unfilled).toEqual(["A"]);
  expect(r.leftover).toEqual({ v1: 5 });
});

test("input order does not matter", () => {
  const r = allocateArrival({ v1: 10 }, [line("C", "v1", 3, 3), line("A", "v1", 4, 1), line("B", "v1", 5, 2)]);
  expect(r.filled).toEqual(["A", "B"]);
  expect(r.unfilled).toEqual(["C"]);
});
