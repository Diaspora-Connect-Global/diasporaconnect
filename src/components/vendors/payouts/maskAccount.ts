/**
 * Payout account numbers and phone numbers are sensitive: they are only ever
 * shown as the last 4 characters ("•••• 4821"), never in full, never logged,
 * never put in a URL.
 */
export function maskedAccount(identifier?: string | null): string | null {
  const compact = identifier?.replace(/\s+/g, '') ?? '';
  if (!compact) return null;
  return compact.length > 4 ? `•••• ${compact.slice(-4)}` : '••••';
}

/** The last 4 characters only, for a screen-reader label. */
export function lastFour(identifier?: string | null): string {
  const compact = identifier?.replace(/\s+/g, '') ?? '';
  return compact.length > 4 ? compact.slice(-4) : '';
}

/**
 * A typed major-unit amount ("12", "12.5", "12,50") to integer minor units,
 * exactly once, with no floating point. Returns null for anything that is not a
 * positive amount with at most 2 decimals, or that does not fit the 32-bit Int
 * the requestPayout mutation takes.
 */
export function majorToMinor(input: string): number | null {
  const text = input.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const [whole, frac = ''] = text.split('.');
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(minor) || minor <= 0 || minor > 2147483647) return null;
  return minor;
}
