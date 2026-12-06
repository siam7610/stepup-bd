const BD_MOBILE = /^01[3-9]\d{8}$/;

/** Returns the 11-digit local form (01XXXXXXXXX) or null when it is not a BD mobile number. */
export function normalizeBdPhone(input: string): string | null {
  let digits = input.replace(/[\s\-()]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (!/^\d+$/.test(digits)) return null;
  if (digits.startsWith("880")) digits = digits.slice(2);
  return BD_MOBILE.test(digits) ? digits : null;
}
