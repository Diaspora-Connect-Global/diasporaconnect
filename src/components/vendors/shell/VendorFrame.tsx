'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Store } from 'lucide-react';

import { Link, usePathname } from '@/i18n/navigation';
import { ICON_CHIP_CLASS } from '@/components/more/MoreLinkCard';
import { cn } from '@/lib/utils';

import { offersProducts, offersServices, useVendorOffering } from '../offering/VendorOfferingContext';
import { VendorSectionNav } from './VendorSectionNav';
import { VENDOR_BTN_PRIMARY, VENDOR_BTN_SECONDARY, VENDOR_CARD } from './vendorUi';

/**
 * The page shell shared by every vendor screen, inside the app's main shell
 * (header + bottom nav): the wallet's scroll area and measure (80vw on a
 * desktop), one workspace header with the two "add" actions, and one section
 * strip. Each screen then opens with its own `VendorScreenHeading` (the h1).
 *
 * It lives in the segment layout, so it stays mounted between screens; each
 * navigation starts at the top.
 */
export function VendorFrame({ storeName, children }: { storeName?: string | null; children: ReactNode }) {
  const t = useTranslations('vendors.shell');
  const pathname = usePathname();
  const scroller = useRef<HTMLDivElement>(null);
  const { offering } = useVendorOffering();

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div ref={scroller} data-testid="vendor-frame" className="h-app-inner overflow-y-auto scrollbar-hide bg-background">
      <div className="mx-auto w-full space-y-5 px-4 py-4 pb-10 lg:w-[80vw] lg:px-0 lg:py-6">
        <header className={cn(VENDOR_CARD, 'overflow-hidden')}>
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl', ICON_CHIP_CLASS)}>
                <Store className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-text-primary sm:text-lg">{storeName || t('title')}</p>
                <p className="truncate text-sm text-text-secondary">{t('subtitle')}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {offersProducts(offering) && (
                <Link href="/vendors/products/add-product" prefetch={false} className={VENDOR_BTN_PRIMARY}>
                  <Plus aria-hidden />
                  {t('addProduct')}
                </Link>
              )}
              {offersServices(offering) && (
                <Link
                  href="/vendors/services/add"
                  prefetch={false}
                  className={offering === 'SERVICES' ? VENDOR_BTN_PRIMARY : VENDOR_BTN_SECONDARY}
                >
                  <Plus aria-hidden />
                  {t('addService')}
                </Link>
              )}
            </div>
          </div>
          <VendorSectionNav />
        </header>
        {children}
      </div>
    </div>
  );
}
