'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Store } from 'lucide-react';

import { Link, usePathname } from '@/i18n/navigation';
import { ICON_CHIP_CLASS } from '@/components/more/MoreLinkCard';
import { cn } from '@/lib/utils';

import { offersProducts, offersServices, useVendorOffering } from '../offering/VendorOfferingContext';
import { VendorSectionNav } from './VendorSectionNav';
import { VendorSectionPicker } from './VendorSectionPicker';
import { VENDOR_BTN_PRIMARY, VENDOR_BTN_SECONDARY, VENDOR_CARD } from './vendorUi';

/**
 * The page shell shared by every vendor screen, inside the app's main shell
 * (header + bottom nav), at the wallet's scroll area and measure (80vw on a
 * desktop). Each screen then opens with its own `VendorScreenHeading` (the h1).
 *
 * - From `xl` (1280px): a sidebar card on the left (shop, Add buttons, the
 *   grouped menu) that stays in view while the screen scrolls. Not from `lg`:
 *   the screens choose their table/card layouts by viewport width, and at
 *   1024px a sidebar would leave them less room than the tablet layout they
 *   switch to there.
 * - Below `xl`: one card on top (shop, Add buttons) whose last row names the
 *   current section and opens every section in a bottom sheet.
 *
 * Which one shows is CSS only (`xl:hidden` / `hidden xl:flex`), so the first
 * paint is already right on every width.
 *
 * It lives in the segment layout, so it stays mounted between screens; each
 * navigation starts at the top.
 */
export function VendorFrame({ storeName, children }: { storeName?: string | null; children: ReactNode }) {
  const pathname = usePathname();
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div ref={scroller} data-testid="vendor-frame" className="h-app-inner overflow-y-auto scrollbar-hide bg-background">
      <div className="mx-auto w-full px-4 py-4 pb-10 lg:w-[80vw] lg:px-0 lg:py-6 xl:grid xl:grid-cols-[15rem_minmax(0,1fr)] xl:items-start xl:gap-6">
        <header className={cn(VENDOR_CARD, 'mb-5 overflow-hidden xl:hidden')}>
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <ShopIdentity storeName={storeName} />
            <AddActions className="flex flex-wrap items-center gap-2" />
          </div>
          <div className="border-t border-border-subtle">
            <VendorSectionPicker />
          </div>
        </header>

        <aside
          data-testid="vendor-sidebar"
          className={cn(
            VENDOR_CARD,
            'hidden overflow-hidden xl:sticky xl:top-6 xl:flex xl:max-h-[calc(92svh_-_3rem)] xl:flex-col',
          )}
        >
          <div className="space-y-3 border-b border-border-subtle p-4">
            <ShopIdentity storeName={storeName} compact />
            <AddActions className="flex flex-col gap-2" stacked />
          </div>
          <VendorSectionNav className="min-h-0 flex-1 overflow-y-auto p-2 [scrollbar-width:thin]" />
        </aside>

        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

/** The shop's name, with "Seller dashboard" under it (or as the name, if the shop has none). */
function ShopIdentity({ storeName, compact = false }: { storeName?: string | null; compact?: boolean }) {
  const t = useTranslations('vendors.shell');
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className={cn('grid shrink-0 place-items-center rounded-xl', compact ? 'size-10' : 'size-11', ICON_CHIP_CLASS)}>
        <Store className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className={cn('line-clamp-2 break-words font-semibold text-text-primary', compact ? 'text-base' : 'text-base sm:text-lg')}>
          {storeName || t('title')}
        </p>
        {storeName ? <p className="truncate text-xs text-text-secondary sm:text-sm">{t('title')}</p> : null}
      </div>
    </div>
  );
}

/** Full width in the laptop sidebar, and 40px tall (a pointer, not a thumb) so the whole menu fits a 768px-high screen. */
const STACKED_BTN = 'w-full min-h-10';

/** "Add product" / "Add service", for the kinds the vendor offers; stacked in the sidebar. */
function AddActions({ className, stacked = false }: { className?: string; stacked?: boolean }) {
  const t = useTranslations('vendors.shell');
  const { offering } = useVendorOffering();
  const products = offersProducts(offering);
  const services = offersServices(offering);
  if (!products && !services) return null;
  return (
    <div className={className}>
      {products && (
        <Link href="/vendors/products/add-product" prefetch={false} className={cn(VENDOR_BTN_PRIMARY, stacked && STACKED_BTN)}>
          <Plus aria-hidden />
          {t('addProduct')}
        </Link>
      )}
      {services && (
        <Link
          href="/vendors/services/add"
          prefetch={false}
          className={cn(offering === 'SERVICES' ? VENDOR_BTN_PRIMARY : VENDOR_BTN_SECONDARY, stacked && STACKED_BTN)}
        >
          <Plus aria-hidden />
          {t('addService')}
        </Link>
      )}
    </div>
  );
}
