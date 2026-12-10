import { formatMinorExact } from '@/lib/compensation';

/** Integer minor units on the wire, shown as currency text (the one division by 100). */
export function money(minor: number | null | undefined, currency: string | null | undefined, locale: string): string {
  const n = typeof minor === 'number' && Number.isFinite(minor) ? Math.max(0, Math.round(minor)) : 0;
  return formatMinorExact(n, currency, locale);
}

export function longDate(iso: string | null | undefined, locale: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}

/** Major-unit text typed by a person ("12.50", "12,5") to integer minor units; null when not a positive amount. */
export function parseMajorToMinor(text: string): number | null {
  const cleaned = text.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

/** Minor units as an editable major-unit string ("12.50"), the default of an amount field. */
export function minorToMajorText(minor: number): string {
  const n = Math.max(0, Math.round(minor));
  return `${Math.floor(n / 100)}.${String(n % 100).padStart(2, '0')}`;
}

/** A fresh key for one attempt; the caller keeps it for the attempt's whole life so a retry reuses it. */
export function newIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
