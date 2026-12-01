'use client';

import { BadgeCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * "Verified" mark for a community / association whose documents the DiaspoPlug team checked
 * (`isVerified`). Icon + text (never colour alone); `iconOnly` keeps the text for screen readers and
 * shows it as a tooltip, for tight spots like card titles.
 */
export function VerifiedBadge({ iconOnly = false, className = '' }: { iconOnly?: boolean; className?: string }) {
  const t = useTranslations('orgApply.verified');
  return (
    <span
      title={t('tooltip')}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-brand-subtle px-2 py-0.5 text-xs font-semibold text-text-brand ${className}`}
    >
      <BadgeCheck className="size-4" aria-hidden />
      <span className={iconOnly ? 'sr-only' : ''}>{t('label')}</span>
    </span>
  );
}
