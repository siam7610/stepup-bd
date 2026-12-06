const takaFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** Formats whole taka as "৳1,250". */
export function formatTaka(amount: number): string {
  return `৳${takaFormat.format(amount)}`;
}

/** percent% of amount, rounded up to whole taka. Integer math only. */
export function ceilPercent(amount: number, percent: number): number {
  const scaled = amount * percent;
  return Math.floor(scaled / 100) + (scaled % 100 === 0 ? 0 : 1);
}
