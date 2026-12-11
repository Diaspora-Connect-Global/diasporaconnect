'use client';

import { useId, type CSSProperties } from 'react';
import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';

import { Link, usePathname } from '@/i18n/navigation';
import { ICON_CHIP_CLASS } from '@/components/more/MoreLinkCard';
import { cn } from '@/lib/utils';

import { useVendorOffering } from '../offering/VendorOfferingContext';
import { currentVendorSection, groupedSectionsForOffering } from './vendorSections';

/**
 * The vendor workspace menu: Overview on its own, then the sections grouped as
 * Shop / Money / Account, so ten entries read as three short lists instead of
 * one row that wraps (laptop) or hides most of itself off-screen (phone).
 *
 * Two looks, same links and the same "current" rule:
 * - `sidebar`: compact rows for the laptop sidebar.
 * - `sheet`: larger touch rows with a one-line hint, for the phone sheet, where
 *   the hint also tells Payouts (money out to you) from Payments (how buyers pay).
 *
 * Exactly one entry carries `aria-current`: `page` on the section's own page,
 * `true` on a page inside it (an order, the add-product form). The current row
 * is shown with a tinted background and a heavier label, never a coloured edge.
 */
export function VendorSectionList({ variant, onNavigate }: { variant: 'sidebar' | 'sheet'; onNavigate?: () => void }) {
  const t = useTranslations('vendors');
  const pathname = usePathname();
  const current = currentVendorSection(pathname);
  const { offering } = useVendorOffering();
  const idBase = useId();
  const sheet = variant === 'sheet';

  return (
    <div className={sheet ? 'space-y-5' : 'space-y-3'}>
      {groupedSectionsForOffering(offering).map(({ key: groupKey, sections }) => {
        const headingId = `${idBase}-${groupKey}`;
        const hasHeading = groupKey !== 'home';
        return (
          <div key={groupKey}>
            {hasHeading ? (
              // A label, not a heading: the menu sits before the screen's h1.
              <p id={headingId} className={cn('px-3 text-xs font-semibold uppercase leading-4 tracking-wide text-text-secondary', sheet ? 'pb-1.5' : 'pb-1')}>
                {t(`shell.groups.${groupKey}`)}
              </p>
            ) : null}
            <ul aria-labelledby={hasHeading ? headingId : undefined} className={sheet ? 'space-y-0.5' : undefined}>
              {sections.map(({ key, href, labelKey, icon: Icon }) => {
                const isCurrent = key === current.key;
                return (
                  <li key={key}>
                    <Link
                      href={href}
                      prefetch={false}
                      onClick={onNavigate}
                      aria-current={isCurrent ? (current.exact ? 'page' : 'true') : undefined}
                      className={cn(
                        'group flex w-full items-center rounded-xl transition-colors',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-text-brand',
                        sheet ? 'min-h-14 gap-3 px-3 py-2' : 'min-h-9 gap-2.5 px-3 py-1.5',
                        isCurrent
                          ? 'bg-surface-brand-light/60 text-text-brand dark:bg-surface-subtle dark:text-text-primary'
                          : 'text-text-primary hover:bg-surface-subtle',
                      )}
                    >
                      {sheet ? (
                        <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', ICON_CHIP_CLASS)}>
                          <Icon className="size-[18px]" aria-hidden="true" />
                        </span>
                      ) : (
                        <Icon
                          className={cn('size-4 shrink-0', isCurrent ? 'text-current' : 'text-text-secondary group-hover:text-text-primary')}
                          aria-hidden="true"
                        />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className={cn('block text-sm', isCurrent ? 'font-semibold' : 'font-medium', sheet ? 'truncate' : 'break-words')}>
                          {t(`sidebar.${labelKey}`)}
                        </span>
                        {sheet ? <span className="block truncate text-xs text-text-secondary">{t(`shell.hints.${labelKey}`)}</span> : null}
                      </span>
                      {sheet && isCurrent ? <Check className="size-4 shrink-0" aria-hidden="true" /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/**
 * CSS-only scroll shadows (no measuring): two covers in the card colour that
 * scroll WITH the list (`local`) hide two soft shadows that stay put (`scroll`),
 * so a shadow shows only at an edge that has more entries past it. It matters
 * on short laptop screens, where the sticky sidebar is capped to the window and
 * the overlay scrollbars of macOS show nothing until you scroll.
 */
const SCROLL_SHADOWS: CSSProperties = {
  background: [
    'linear-gradient(var(--surface-default) 30%, transparent) top / 100% 24px no-repeat local',
    'linear-gradient(transparent, var(--surface-default) 70%) bottom / 100% 24px no-repeat local',
    'radial-gradient(farthest-side at 50% 0, color-mix(in srgb, var(--text-primary) 16%, transparent), transparent) top / 100% 10px no-repeat scroll',
    'radial-gradient(farthest-side at 50% 100%, color-mix(in srgb, var(--text-primary) 16%, transparent), transparent) bottom / 100% 10px no-repeat scroll var(--surface-default)',
  ].join(', '),
};

/** The laptop sidebar's menu (inside the sidebar card, under the shop and its Add buttons). */
export function VendorSectionNav({ className }: { className?: string }) {
  const t = useTranslations('vendors.shell');
  return (
    <nav aria-label={t('navLabel')} className={className} style={SCROLL_SHADOWS}>
      <VendorSectionList variant="sidebar" />
    </nav>
  );
}
