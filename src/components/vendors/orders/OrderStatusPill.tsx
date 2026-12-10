'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import type { OrderStatus } from '@/services/gql/types/vendor';

const PILL = 'inline-flex max-w-full items-center rounded-full px-2.5 py-1 text-xs font-medium';

type Tone = 'success' | 'warning' | 'danger' | 'info';

const TONE_CLASS: Record<Tone, string> = {
  success: 'bg-surface-success text-text-success',
  warning: 'bg-surface-warning text-text-warning',
  danger: 'bg-surface-danger text-text-danger',
  info: 'bg-surface-info text-text-info',
};

/** Tone + translation key for each order status. One table, used by every vendor order screen. */
const STATUS: Record<OrderStatus, { tone: Tone; key: string }> = {
  CREATED: { tone: 'warning', key: 'awaitingPayment' },
  PAID: { tone: 'warning', key: 'paid' },
  IN_PROGRESS: { tone: 'info', key: 'inProgress' },
  SHIPPED: { tone: 'info', key: 'inTransit' },
  // Older names for CREATED / PAID.
  PENDING_PAYMENT: { tone: 'warning', key: 'awaitingPayment' },
  PAYMENT_CONFIRMED: { tone: 'warning', key: 'paid' },
  DELIVERED: { tone: 'success', key: 'delivered' },
  COMPLETED: { tone: 'success', key: 'completed' },
  CANCELLED: { tone: 'danger', key: 'cancelled' },
  DISPUTED: { tone: 'danger', key: 'disputed' },
  REFUNDED: { tone: 'danger', key: 'refunded' },
};

/** A small coloured pill: label text and tone, so state is never colour-only. */
export function StatusPill({ tone, children }: { tone: Tone | 'neutral'; children: React.ReactNode }) {
  return (
    <span className={cn(PILL, tone === 'neutral' ? 'bg-surface-subtle text-text-secondary' : TONE_CLASS[tone])}>
      <span className="truncate">{children}</span>
    </span>
  );
}

/**
 * `offPlatform`: the buyer pays outside DiaspoPlug, so CREATED does not mean "awaiting payment"
 * (payment has its own pill); it is simply a new order.
 */
export function OrderStatusPill({ status, offPlatform = false }: { status: OrderStatus | string; offPlatform?: boolean }) {
  const t = useTranslations('vendors.orders');
  if (offPlatform && status === 'CREATED') return <StatusPill tone="info">{t('newOrder')}</StatusPill>;
  const known = STATUS[status as OrderStatus];
  if (!known) return <StatusPill tone="neutral">{t('statusUnknown')}</StatusPill>;
  return <StatusPill tone={known.tone}>{t(known.key)}</StatusPill>;
}
