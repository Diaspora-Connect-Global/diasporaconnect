import type { LucideIcon } from 'lucide-react';
import { BriefcaseBusiness, Building2, CalendarClock, ChartLine, CreditCard, LayoutGrid, Package, ReceiptText, ShieldCheck, Wallet } from 'lucide-react';

export type VendorSectionKey = 'overview' | 'orders' | 'products' | 'preorders' | 'services' | 'sales' | 'payouts' | 'payments' | 'verification' | 'business';

export interface VendorSection {
  key: VendorSectionKey;
  /** Locale-less: `Link` from `@/i18n/navigation` adds the locale. */
  href: string;
  /** Key under `vendors.sidebar`. */
  labelKey: VendorSectionKey;
  icon: LucideIcon;
}

export const VENDOR_SECTIONS: VendorSection[] = [
  { key: 'overview', href: '/vendors', labelKey: 'overview', icon: LayoutGrid },
  { key: 'orders', href: '/vendors/orders', labelKey: 'orders', icon: ReceiptText },
  { key: 'products', href: '/vendors/products', labelKey: 'products', icon: Package },
  { key: 'preorders', href: '/vendors/preorders', labelKey: 'preorders', icon: CalendarClock },
  { key: 'services', href: '/vendors/services', labelKey: 'services', icon: BriefcaseBusiness },
  { key: 'sales', href: '/vendors/sales', labelKey: 'sales', icon: ChartLine },
  { key: 'payouts', href: '/vendors/payouts', labelKey: 'payouts', icon: Wallet },
  { key: 'payments', href: '/vendors/payments', labelKey: 'payments', icon: CreditCard },
  { key: 'verification', href: '/vendors/verification', labelKey: 'verification', icon: ShieldCheck },
  { key: 'business', href: '/vendors/business', labelKey: 'business', icon: Building2 },
];

/**
 * The tabs a vendor sees: products (and pre-orders) only for a vendor who sells products,
 * services only for one who offers services, both for BOTH. While the offering
 * is still loading (`null`) neither kind-specific tab shows, so the strip never
 * flashes the wrong tabs.
 */
export function sectionsForOffering(offering: 'PRODUCTS' | 'SERVICES' | 'BOTH' | null): VendorSection[] {
  const products = offering === 'PRODUCTS' || offering === 'BOTH';
  const services = offering === 'SERVICES' || offering === 'BOTH';
  return VENDOR_SECTIONS.filter((s) => (s.key === 'products' || s.key === 'preorders' ? products : s.key === 'services' ? services : true));
}

/**
 * Which section a locale-less path belongs to, and whether it IS that section's
 * page (`/vendors/orders`) or a page inside it (`/vendors/orders/123`).
 */
export function currentVendorSection(pathname: string): { key: VendorSectionKey; exact: boolean } {
  const parts = pathname.split('/').filter(Boolean);
  const i = parts.indexOf('vendors');
  const rest = i === -1 ? [] : parts.slice(i + 1);
  const match = VENDOR_SECTIONS.find((s) => s.key !== 'overview' && s.key === rest[0]);
  if (!match) return { key: 'overview', exact: rest.length === 0 };
  return { key: match.key, exact: rest.length === 1 };
}
