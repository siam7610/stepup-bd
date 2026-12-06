import type { Availability } from "@/lib/domain/types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2027-01-12" → "12 Jan" (no Date parsing, so no timezone shift). */
export function formatArrival(isoDate: string): string {
  const [, m, d] = isoDate.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

export function AvailabilityBadge({
  availability,
  expectedArrival,
  className = "",
}: {
  availability: Availability;
  expectedArrival?: string | null;
  className?: string;
}) {
  const base = `inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${className}`;
  if (availability === "IN_STOCK") {
    return (
      <span className={`${base} border-emerald-500/30 bg-emerald-500/10 text-emerald-300`}>
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        In stock
      </span>
    );
  }
  if (availability === "PRE_ORDER") {
    return (
      <span className={`${base} border-brand-500/30 bg-brand-500/10 text-brand-400`}>
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-400" />
        {expectedArrival ? `Pre-order · arrives ~${formatArrival(expectedArrival)}` : "Pre-order"}
      </span>
    );
  }
  return <span className={`${base} border-gray-600 bg-gray-700/30 text-gray-400`}>Out of stock</span>;
}
