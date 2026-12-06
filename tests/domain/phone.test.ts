import { expect, test } from "vitest";
import { normalizeBdPhone } from "@/lib/domain/phone";

test.each([
  ["01712345678", "01712345678"],
  ["+880 1712-345678", "01712345678"],
  ["8801712345678", "01712345678"],
  [" 019 1234 5678 ", "01912345678"],
])("normalizes %s", (input, expected) => {
  expect(normalizeBdPhone(input)).toBe(expected);
});

test.each([["0171234567"], ["01212345678"], ["abc"], [""], ["017123456789"]])(
  "rejects %s",
  (input) => {
    expect(normalizeBdPhone(input)).toBeNull();
  },
);
