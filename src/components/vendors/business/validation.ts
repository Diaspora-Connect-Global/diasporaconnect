/**
 * Client-side validation for the public business details, mirroring the
 * server's rules (contract `UpdateVendorProfileInput`). The server stays the
 * authority; this only saves a round trip and points at the field.
 */

export interface BusinessFormValues {
  displayName: string;
  description: string;
  logoUrl: string;
  businessEmail: string;
  businessPhone: string;
  website: string;
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
  /** ISO 3166-1 alpha-2, or ''. */
  country: string;
}

export type BusinessField = keyof BusinessFormValues;
/** Error code per field; the view maps it to translated text. */
export type BusinessErrors = Partial<Record<BusinessField, 'required' | 'min' | 'max' | 'email' | 'phone' | 'website' | 'country'>>;

export const LIMITS = { nameMin: 2, nameMax: 80, bio: 2000, email: 254, website: 300, addressPart: 120 } as const;

/** Spaces, dashes, dots and brackets are allowed in what people type; the stored number has none. */
export function normalizePhone(raw: string): string {
  return raw.replace(/[\s\-().]/g, '');
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const E164 = /^\+[1-9]\d{6,14}$/;

export function isHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateBusiness(v: BusinessFormValues): BusinessErrors {
  const e: BusinessErrors = {};
  const name = v.displayName.trim();
  if (!name) e.displayName = 'required';
  else if (name.length < LIMITS.nameMin) e.displayName = 'min';
  else if (name.length > LIMITS.nameMax) e.displayName = 'max';

  if (v.description.length > LIMITS.bio) e.description = 'max';

  const email = v.businessEmail.trim();
  if (email && (email.length > LIMITS.email || !EMAIL.test(email))) e.businessEmail = 'email';

  const phone = normalizePhone(v.businessPhone.trim());
  if (phone && !E164.test(phone)) e.businessPhone = 'phone';

  const site = v.website.trim();
  if (site && (site.length > LIMITS.website || !isHttpUrl(site))) e.website = 'website';

  for (const f of ['line1', 'line2', 'city', 'region', 'postalCode'] as const) {
    if (v[f].trim().length > LIMITS.addressPart) e[f] = 'max';
  }
  if (v.country && !/^[A-Za-z]{2}$/.test(v.country)) e.country = 'country';
  return e;
}

const orNull = (s: string) => (s.trim() === '' ? null : s.trim());

/** The mutation input: an emptied optional field is sent as null, which clears it. */
export function toUpdateInput(v: BusinessFormValues) {
  const address = {
    line1: orNull(v.line1),
    line2: orNull(v.line2),
    city: orNull(v.city),
    region: orNull(v.region),
    postalCode: orNull(v.postalCode),
    country: v.country ? v.country.toUpperCase() : null,
  };
  const hasAddress = Object.values(address).some((x) => x !== null);
  return {
    displayName: v.displayName.trim(),
    description: orNull(v.description),
    logoUrl: orNull(v.logoUrl),
    businessEmail: orNull(v.businessEmail),
    businessPhone: orNull(normalizePhone(v.businessPhone.trim())),
    website: orNull(v.website),
    address: hasAddress ? address : null,
  };
}
