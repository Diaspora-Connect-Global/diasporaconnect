'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown } from 'lucide-react';

import { usePathname } from '@/i18n/navigation';
import { ICON_CHIP_CLASS } from '@/components/more/MoreLinkCard';
import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetHeader,
  BottomSheetTitle,
  BottomSheetTrigger,
} from '@/components/ui/bottom-sheet';
import { cn } from '@/lib/utils';

import { VendorSectionList } from './VendorSectionNav';
import { VENDOR_SECTIONS, currentVendorSection } from './vendorSections';

/**
 * The workspace menu below the laptop breakpoint: one row that names the section
 * you are in, and opens every section, grouped, in a bottom sheet. It replaces a
 * sideways-scrolling tab strip that showed three of ten tabs with no sign the
 * rest existed.
 *
 * The row is the sheet's Radix `Trigger`, so focus returns to it when the sheet
 * closes. Picking a section closes the sheet straight away (and again once the
 * new path lands, for Back/Forward while it is open).
 */
export function VendorSectionPicker({ className }: { className?: string }) {
  const t = useTranslations('vendors');
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const current = currentVendorSection(pathname);
  const section = VENDOR_SECTIONS.find((s) => s.key === current.key) ?? VENDOR_SECTIONS[0];
  const Icon = section.icon;

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <BottomSheet open={open} onOpenChange={setOpen}>
      <BottomSheetTrigger asChild>
        <button
          type="button"
          data-testid="vendor-section-picker"
          className={cn(
            'flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-surface-subtle',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-text-brand',
            className,
          )}
        >
          <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', ICON_CHIP_CLASS)}>
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-text-primary">{t(`sidebar.${section.labelKey}`)}</span>
          <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-text-brand dark:text-text-primary">
            {t('shell.allSections')}
            <ChevronDown className="size-4" aria-hidden="true" />
          </span>
        </button>
      </BottomSheetTrigger>
      <BottomSheetContent className="sm:max-w-lg">
        <BottomSheetHeader>
          <BottomSheetTitle>{t('shell.title')}</BottomSheetTitle>
          <BottomSheetDescription className="sr-only">{t('shell.sheetDescription')}</BottomSheetDescription>
        </BottomSheetHeader>
        <nav aria-label={t('shell.navLabel')}>
          <VendorSectionList variant="sheet" onNavigate={() => setOpen(false)} />
        </nav>
      </BottomSheetContent>
    </BottomSheet>
  );
}
