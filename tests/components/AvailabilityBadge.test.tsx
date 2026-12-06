// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { AvailabilityBadge, formatArrival } from "@/components/AvailabilityBadge";

test("pre-order shows the expected arrival day", () => {
  render(<AvailabilityBadge availability="PRE_ORDER" expectedArrival="2027-01-12" />);
  expect(screen.getByText("Pre-order · arrives ~12 Jan")).toBeInTheDocument();
});

test("in stock and out of stock labels", () => {
  render(<AvailabilityBadge availability="IN_STOCK" />);
  expect(screen.getByText("In stock")).toBeInTheDocument();
  render(<AvailabilityBadge availability="OUT_OF_STOCK" />);
  expect(screen.getByText("Out of stock")).toBeInTheDocument();
});

test("formatArrival reads the date without timezone drift", () => {
  expect(formatArrival("2027-01-01")).toBe("1 Jan");
});
