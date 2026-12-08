'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { VENDOR_LINK } from '@/components/vendors/shell';

export function BackToPayouts() {
  const t = useTranslations('vendors.payouts');
  const locale = useLocale();
  return (
    <Link href={`/${locale}/vendors/payouts`} className={VENDOR_LINK}>
      <ArrowLeft className="size-4" aria-hidden />
      {t('backToPayouts')}
    </Link>
  );
}
