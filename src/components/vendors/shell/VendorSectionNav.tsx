'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';

import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { useVendorOffering } from '../offering/VendorOfferingContext';
import { currentVendorSection, sectionsForOffering } from './vendorSections';

/**
 * The one navigation every vendor screen shares (same pattern as the circle
 * section strip). Below `md` the row scrolls sideways with a thin visible
 * scrollbar (a mouse cannot swipe); from `md` it wraps, so a long translation
 * never hides a tab. The current tab scrolls itself into view on a phone.
 *
 * Exactly one tab carries `aria-current`: `page` on the section's own page,
 * `true` on a page inside it (an order, the add-product form).
 */
export function VendorSectionNav({ className }: { className?: string }) {
  const t = useTranslations('vendors');
  const pathname = usePathname();
  const current = currentVendorSection(pathname);
  const { offering } = useVendorOffering();
  const currentRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [pathname]);

  return (
    <nav aria-label={t('shell.navLabel')} className={cn('border-t border-border-subtle', className)}>
      <ul className="flex items-stretch gap-0.5 overflow-x-auto px-2 [scrollbar-width:thin] md:flex-wrap md:overflow-x-visible md:px-4">
        {sectionsForOffering(offering).map(({ key, href, labelKey, icon: Icon }) => {
          const isCurrent = key === current.key;
          return (
            <li key={key} className="shrink-0">
              <Link
                ref={isCurrent ? currentRef : undefined}
                href={href}
                prefetch={false}
                aria-current={isCurrent ? (current.exact ? 'page' : 'true') : undefined}
                className={cn(
                  'inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition-colors [&_svg]:size-4 [&_svg]:shrink-0',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-text-brand',
                  isCurrent
                    ? 'border-surface-brand text-text-brand dark:border-text-primary dark:text-text-primary'
                    : 'border-transparent text-text-secondary hover:bg-surface-subtle hover:text-text-primary',
                )}
              >
                <Icon aria-hidden="true" />
                {t(`sidebar.${labelKey}`)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
