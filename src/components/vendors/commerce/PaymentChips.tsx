'use client';

import { useTranslations } from 'next-intl';

import { StatusPill } from '@/components/vendors/orders/OrderStatusPill';

const KNOWN_METHODS = ['PLATFORM', 'PAYMENT_LINK', 'PAY_ON_DELIVERY', 'ARRANGE_WITH_VENDOR'];
const STATUS_TONE = { UNPAID: 'warning', PENDING: 'info', PARTIALLY_PAID: 'info', PAID: 'success', REFUNDED: 'danger' } as const;

/** How the order is paid. Text only, so it never relies on colour. */
export function PaymentMethodChip({ method }: { method?: string | null }) {
  const t = useTranslations('vendors.orders.payment');
  if (!method) return null;
  return <StatusPill tone="neutral">{KNOWN_METHODS.includes(method) ? t(`method.${method}`) : t('method.UNKNOWN')}</StatusPill>;
}

/** Where the money stands: unpaid, waiting for the vendor, part paid, paid, refunded. */
export function PaymentStatusPill({ status }: { status?: string | null }) {
  const t = useTranslations('vendors.orders.payment');
  if (!status) return null;
  const tone = STATUS_TONE[status as keyof typeof STATUS_TONE];
  if (!tone) return <StatusPill tone="neutral">{t('status.UNKNOWN')}</StatusPill>;
  return <StatusPill tone={tone}>{t(`status.${status}`)}</StatusPill>;
}

/** Marker for an order with a buyer-reported payment waiting for the vendor's decision. */
export function AwaitingConfirmationPill({ count }: { count?: number | null }) {
  const t = useTranslations('vendors.orders.payment');
  if (!count || count < 1) return null;
  return <StatusPill tone="warning">{t('awaitingConfirmation')}</StatusPill>;
}
