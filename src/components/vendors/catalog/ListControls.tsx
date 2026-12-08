'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

import { VENDOR_BTN_SECONDARY } from '@/components/vendors/shell';
import { cn } from '@/lib/utils';

export type StatusFilter = 'all' | 'PUBLISHED' | 'DRAFT';

/** Status filter as a row of toggle pills (wraps on phones). */
export function StatusFilterTabs({
  value,
  onChange,
  labels,
  ariaLabel,
}: {
  value: StatusFilter;
  onChange: (next: StatusFilter) => void;
  labels: Record<StatusFilter, string>;
  ariaLabel: string;
}) {
  const options: StatusFilter[] = ['all', 'PUBLISHED', 'DRAFT'];
  return (
    <div role="group" aria-label={ariaLabel} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const active = value === option;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option)}
            className={cn(
              'min-h-9 rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand',
              active ? 'bg-surface-brand text-white' : 'border border-border-subtle bg-surface-default text-text-secondary hover:bg-surface-subtle',
            )}
          >
            {labels[option]}
          </button>
        );
      })}
    </div>
  );
}

/** Previous / next with "Page x of y". Renders nothing for a single page. */
export function PageNav({
  page,
  totalPages,
  onPage,
  pageLabel,
  previousLabel,
  nextLabel,
}: {
  page: number;
  totalPages: number;
  onPage: (next: number) => void;
  pageLabel: string;
  previousLabel: string;
  nextLabel: string;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={pageLabel} className="flex items-center justify-center gap-3">
      <button type="button" className={cn(VENDOR_BTN_SECONDARY, 'min-h-9 px-3')} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={previousLabel}>
        <ChevronLeft aria-hidden="true" />
      </button>
      <span className="text-sm text-text-secondary">{pageLabel}</span>
      <button type="button" className={cn(VENDOR_BTN_SECONDARY, 'min-h-9 px-3')} disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label={nextLabel}>
        <ChevronRight aria-hidden="true" />
      </button>
    </nav>
  );
}
