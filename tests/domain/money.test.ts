import { describe, expect, test } from "vitest";
import { ceilPercent, formatTaka } from "@/lib/domain/money";

describe("formatTaka", () => {
  test("formats with taka sign and thousands separators", () => {
    expect(formatTaka(1250)).toBe("৳1,250");
    expect(formatTaka(18999)).toBe("৳18,999");
    expect(formatTaka(0)).toBe("৳0");
  });
});

describe("ceilPercent", () => {
  test("rounds partial taka up", () => {
    expect(ceilPercent(999, 30)).toBe(300);
    expect(ceilPercent(18999, 50)).toBe(9500);
  });
  test("exact values stay exact", () => {
    expect(ceilPercent(2450, 30)).toBe(735);
    expect(ceilPercent(1000, 100)).toBe(1000);
  });
});
