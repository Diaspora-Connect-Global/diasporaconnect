import type { LucideIcon } from 'lucide-react';
import { BriefcaseBusiness, Building2, CalendarClock, ChartLine, CreditCard, LayoutGrid, Package, ReceiptText, ShieldCheck, Wallet } from 'lucide-react';

export type VendorSectionKey = 'overview' | 'orders' | 'products' | 'preorders' | 'services' | 'sales' | 'payouts' | 'payments' | 'verification' | 'business';

/**
 * The menu's groups, in display order. `home` is Overview on its own at the top,
 * with no heading; the others carry a heading (key under `vendors.shell.groups`).
 */
export type VendorSectionGroupKey = 'home' | 'shop' | 'money' | 'account';

export interface VendorSection {
  key: VendorSectionKey;
  /** Locale-less: `Link` from `@/i18n/navigation` adds the locale. */
  href: string;
  /** Key under `vendors.sidebar` (the label) and `vendors.shell.hints` (the one-line hint). */
  labelKey: VendorSectionKey;
  icon: LucideIcon;
  group: VendorSectionGroupKey;
}

export const VENDOR_SECTIONS: VendorSection[] = [
  { key: 'overview', href: '/vendors', labelKey: 'overview', icon: LayoutGrid, group: 'home' },
  { key: 'orders', href: '/vendors/orders', labelKey: 'orders', icon: ReceiptText, group: 'shop' },
  { key: 'products', href: '/vendors/products', labelKey: 'products', icon: Package, group: 'shop' },
  { key: 'preorders', href: '/vendors/preorders', labelKey: 'preorders', icon: CalendarClock, group: 'shop' },
  { key: 'services', href: '/vendors/services', labelKey: 'services', icon: BriefcaseBusiness, group: 'shop' },
  { key: 'sales', href: '/vendors/sales', labelKey: 'sales', icon: ChartLine, group: 'money' },
  { key: 'payouts', href: '/vendors/payouts', labelKey: 'payouts', icon: Wallet, group: 'money' },
  { key: 'payments', href: '/vendors/payments', labelKey: 'payments', icon: CreditCard, group: 'money' },
  { key: 'verification', href: '/vendors/verification', labelKey: 'verification', icon: ShieldCheck, group: 'account' },
  { key: 'business', href: '/vendors/business', labelKey: 'business', icon: Building2, group: 'account' },
];

const GROUP_ORDER: VendorSectionGroupKey[] = ['home', 'shop', 'money', 'account'];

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

/** The same sections, grouped for the menu. A group with nothing in it is left out. */
export function groupedSectionsForOffering(
  offering: 'PRODUCTS' | 'SERVICES' | 'BOTH' | null,
): Array<{ key: VendorSectionGroupKey; sections: VendorSection[] }> {
  const visible = sectionsForOffering(offering);
  return GROUP_ORDER.map((key) => ({ key, sections: visible.filter((s) => s.group === key) })).filter((g) => g.sections.length > 0);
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
