'use client';

import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';

import { VENDOR_BTN_PRIMARY } from '../shell/vendorUi';
import { offersProducts, useVendorOffering } from './VendorOfferingContext';

/**
 * The empty-state call to action on the overview, orders and sales screens:
 * "Add product" for a vendor who sells products (or both), "Add service" for
 * a services-only vendor, nothing until the offering is known.
 */
export function AddListingCta() {
  const t = useTranslations('vendors.shell');
  const { offering } = useVendorOffering();
  if (offering === null) return null;
  const products = offersProducts(offering);
  return (
    <Link href={products ? '/vendors/products/add-product' : '/vendors/services/add'} prefetch={false} className={VENDOR_BTN_PRIMARY}>
      {products ? t('addProduct') : t('addService')}
    </Link>
  );
}
