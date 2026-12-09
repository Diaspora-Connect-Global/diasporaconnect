'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Globe } from 'lucide-react';

import PageLoader from '@/components/custom/PageLoader';
import { ErrorState } from '@/components/feedback';

import { useVendorOffering } from '../offering';
import { VENDOR_CARD, VENDOR_CARD_PAD } from '../shell/vendorUi';
import { VendorScreenHeading } from '../shell/VendorScreenHeading';
import { AddressReminder } from './AddressReminder';
import { BusinessForm } from './BusinessForm';
import { OfferingSection } from './OfferingSection';

export function BusinessView() {
  const t = useTranslations('vendors.business');
  const { business, offering, refetch } = useVendorOffering();

  // A link to #offering lands on the section once the page has rendered.
  useEffect(() => {
    if (business && window.location.hash === '#offering') document.getElementById('offering')?.scrollIntoView({ block: 'start' });
  }, [business]);

  if (!business && offering === null) return <PageLoader />;
  if (!business) {
    return (
      <div className={VENDOR_CARD}>
        <ErrorState
          title={t('loadFailedTitle')}
          description={t('loadFailedBody')}
          retryLabel={t('retry')}
          onRetry={async () => {
            await refetch();
          }}
         
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <VendorScreenHeading title={t('title')} subtitle={t('subtitle')} />

      <AddressReminder />

      <div className={`${VENDOR_CARD} ${VENDOR_CARD_PAD} space-y-5`}>
        <p data-testid="public-notice" className="flex items-start gap-2 rounded-xl bg-surface-info p-3 text-sm font-medium text-text-info sm:text-base">
          <Globe className="mt-0.5 size-5 shrink-0" aria-hidden />
          <span>
            {t('publicNotice')} {t('ownerNotice')}
          </span>
        </p>
        <BusinessForm key={business.id} business={business} />
      </div>

      <OfferingSection business={business} onChanged={refetch} />
    </div>
  );
}
