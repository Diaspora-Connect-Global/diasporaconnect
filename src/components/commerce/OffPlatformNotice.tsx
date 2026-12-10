'use client';

import { Info } from 'lucide-react';
import { useTranslations } from 'next-intl';

/** The plain notice shown before any off-platform order is placed (spec 3.2): both sentences. */
export function OffPlatformNotice({ vendorName }: { vendorName?: string | null }) {
  const t = useTranslations('commerceBuyer.notice');
  const vendor = vendorName?.trim() || t('theSeller');
  return (
    <div role="note" className="flex gap-3 rounded-xl bg-surface-warning p-3 text-sm text-text-primary" data-testid="off-platform-notice">
      <Info className="mt-0.5 size-4 shrink-0 text-text-warning" aria-hidden />
      <div className="min-w-0 space-y-1 break-words">
        <p>{t('payDirectly', { vendor })}</p>
        <p>{t('seesAddress', { vendor })}</p>
      </div>
    </div>
  );
}
