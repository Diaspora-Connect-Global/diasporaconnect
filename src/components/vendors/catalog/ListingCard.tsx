import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { ICON_CHIP_CLASS } from '@/components/more/MoreLinkCard';
import { VENDOR_CARD } from '@/components/vendors/shell';
import { cn } from '@/lib/utils';

import { StatusPill } from './StatusPill';

export interface ListingCardProps {
  title: string;
  /** Image URL; without one an icon tile is drawn. */
  image?: string | null;
  icon: LucideIcon;
  /** Already formatted price. */
  price: string;
  status: string;
  statusLabel: string;
  /** One quiet line under the price (stock, milestones). */
  meta?: string;
  actions: ReactNode;
}

/** One catalogue entry (product or service package) as a card. */
export function ListingCard({ title, image, icon: Icon, price, status, statusLabel, meta, actions }: ListingCardProps) {
  return (
    <article className={cn(VENDOR_CARD, 'flex min-w-0 flex-1 flex-col overflow-hidden')}>
      <div className="grid aspect-[4/3] place-items-center bg-surface-subtle">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
        ) : (
          <span className={cn('grid size-14 place-items-center rounded-full', ICON_CHIP_CLASS)}>
            <Icon className="size-6" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <h2 className="min-w-0 truncate text-base font-semibold text-text-primary" title={title}>
            {title}
          </h2>
          <StatusPill status={status} label={statusLabel} />
        </div>
        <p className="text-base font-semibold text-text-primary">{price}</p>
        {meta ? <p className="text-sm text-text-secondary">{meta}</p> : null}
        <div className="mt-auto flex flex-wrap gap-2 pt-2">{actions}</div>
      </div>
    </article>
  );
}
