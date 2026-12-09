'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Briefcase, Package } from 'lucide-react';

import PageLoader from '@/components/custom/PageLoader';
import { Link } from '@/i18n/navigation';

import { VENDOR_BTN_PRIMARY, VENDOR_CARD, VENDOR_CARD_PAD } from '../shell/vendorUi';
import { offersProducts, offersServices, useVendorOffering } from './VendorOfferingContext';

/**
 * Wraps the product pages (`kind="products"`) and the service pages
 * (`kind="services"`). A vendor who does not offer that kind sees a plain
 * explanation and a link to ask for it, never a blank page or a redirect.
 */
export function VendorKindGuard({ kind, children }: { kind: 'products' | 'services'; children: ReactNode }) {
  const t = useTranslations('vendors.kindGuard');
  const { offering } = useVendorOffering();

  if (offering === null) return <PageLoader />;
  if (kind === 'products' ? offersProducts(offering) : offersServices(offering)) return <>{children}</>;

  const Icon = kind === 'products' ? Package : Briefcase;
  return (
    <section aria-labelledby="vendor-kind-guard-title" data-testid="vendor-kind-guard" className={`${VENDOR_CARD} ${VENDOR_CARD_PAD} flex flex-col items-start gap-3`}>
      <span className="grid size-11 place-items-center rounded-full bg-surface-info text-text-info">
        <Icon className="size-5" aria-hidden />
      </span>
      <h1 id="vendor-kind-guard-title" className="text-xl font-bold text-text-primary sm:text-2xl">
        {t(kind === 'products' ? 'productsTitle' : 'servicesTitle')}
      </h1>
      <p className="text-sm text-text-secondary sm:text-base">{t(kind === 'products' ? 'productsBody' : 'servicesBody')}</p>
      <Link href="/vendors/business#offering" prefetch={false} className={VENDOR_BTN_PRIMARY}>
        {t('cta')}
      </Link>
    </section>
  );
}
