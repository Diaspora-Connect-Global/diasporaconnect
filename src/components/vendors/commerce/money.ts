import { toMinorUnits } from '@/types/money';

/**
 * A major-unit amount typed by the seller ("19.99") -> integer minor units.
 * Converted exactly once, here, at the input boundary. null = not a valid amount
 * (more than 2 decimals, negative, not a number, or not a safe integer after x100).
 */
export function parseMajorToMinor(input: string): number | null {
  const v = input.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return null;
  const minor = toMinorUnits(Number(v));
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Integer minor units -> the text shown in a price input ("19.99"). Display boundary only. */
export function minorToInput(minor: number | null | undefined): string {
  if (minor == null || !Number.isFinite(minor)) return '';
  const cents = Math.abs(minor) % 100;
  const major = (Math.abs(minor) - cents) / 100;
  return `${minor < 0 ? '-' : ''}${major}.${String(cents).padStart(2, '0')}`;
}

/** An ISO instant from the API -> the value of a `datetime-local` input (local time). */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** A `datetime-local` value -> an ISO instant for the API (null when empty or invalid). */
export function localInputToIso(local: string): string | null {
  if (!local) return null;
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
