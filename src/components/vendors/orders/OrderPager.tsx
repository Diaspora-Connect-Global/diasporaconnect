'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

import { VENDOR_BTN_SECONDARY } from '@/components/vendors/shell';

export interface OrderPagerProps {
  rowsPerPage: number;
  onRowsPerPage: (n: number) => void;
  page: number;
  totalPages: number;
  onPage: (n: number) => void;
  labels: { rowsPerPage: string; page: string; previous: string; next: string };
  options?: number[];
}

/** Rows-per-page + previous/next, shared by the Orders and Sales lists. */
export function OrderPager({
  rowsPerPage,
  onRowsPerPage,
  page,
  totalPages,
  onPage,
  labels,
  options = [10, 25, 50],
}: OrderPagerProps) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <label className="flex items-center gap-2 text-sm text-text-secondary">
        <span>{labels.rowsPerPage}</span>
        <select
          value={rowsPerPage}
          onChange={(e) => onRowsPerPage(Number(e.target.value))}
          className="min-h-11 rounded-xl border border-border-subtle bg-surface-default px-3 text-base text-text-primary focus:outline-none focus:ring-2 focus:ring-text-brand/30 sm:text-sm"
        >
          {options.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-3">
        <span className="text-sm text-text-secondary">{labels.page}</span>
        <button
          type="button"
          onClick={() => onPage(Math.max(1, page - 1))}
          disabled={page <= 1}
          aria-label={labels.previous}
          className={`${VENDOR_BTN_SECONDARY} !px-3`}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onPage(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          aria-label={labels.next}
          className={`${VENDOR_BTN_SECONDARY} !px-3`}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
