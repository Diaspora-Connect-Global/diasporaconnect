'use client';

import type { ReactNode } from 'react';
import { Search } from 'lucide-react';

import { VENDOR_INPUT } from '@/components/vendors/shell';

/** Search box + a slot for a filter select, shared by Orders and Sales. */
export function OrderToolbar({
  search,
  onSearch,
  placeholder,
  children,
}: {
  search: string;
  onSearch: (v: string) => void;
  placeholder: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative min-w-[12rem] flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-tertiary" aria-hidden="true" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className={`${VENDOR_INPUT} pl-9`}
        />
      </div>
      {children}
    </div>
  );
}
