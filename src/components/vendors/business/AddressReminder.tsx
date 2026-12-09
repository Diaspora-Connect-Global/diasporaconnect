'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { MapPin, X } from 'lucide-react';

import { Link } from '@/i18n/navigation';

import { useVendorOffering } from '../offering';
import { VENDOR_LINK } from '../shell/vendorUi';

/**
 * Nudges a vendor to add a business address (it stays optional) until street,
 * city and country are all filled. Dismissing only hides it for the current
 * visit (component state, nothing stored). Draws nothing until the vendor's
 * details are known, so it never flashes for someone who already has one.
 */
export function AddressReminder({ linkToBusiness = false }: { linkToBusiness?: boolean }) {
  const t = useTranslations('vendors.business.addressReminder');
  const { business } = useVendorOffering();
  const [dismissed, setDismissed] = useState(false);
  if (!business || dismissed) return null;
  const a = business.address;
  if (a?.line1?.trim() && a?.city?.trim() && a?.country?.trim()) return null;

  return (
    <div role="note" data-testid="address-reminder" className="flex items-start gap-3 rounded-2xl bg-surface-info p-4 text-text-info">
      <MapPin className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">{t('title')}</p>
        <p className="mt-0.5">{t('body')}</p>
        {linkToBusiness && (
          <Link href="/vendors/business" prefetch={false} className={`${VENDOR_LINK} mt-1`}>
            {t('cta')}
          </Link>
        )}
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label={t('dismiss')}
        className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface-default/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
