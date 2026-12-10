'use client';

import { AlertTriangle, CheckCircle2, CircleDashed, Clock, Hourglass, Package, PackageCheck, RotateCcw, Truck, XCircle, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const TONE: Record<Tone, string> = {
  success: 'bg-surface-success text-text-success',
  warning: 'bg-surface-warning text-text-warning',
  danger: 'bg-surface-danger text-text-danger',
  info: 'bg-surface-info text-text-info',
  neutral: 'bg-surface-subtle text-text-secondary',
};

/** Icon + text on a tinted background: state is never colour alone, and never a coloured border. */
function Chip({ tone, Icon, children }: { tone: Tone; Icon: LucideIcon; children: React.ReactNode }) {
  return (
    <span className={`inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${TONE[tone]}`}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{children}</span>
    </span>
  );
}

const PAYMENT: Record<string, { tone: Tone; Icon: LucideIcon }> = {
  UNPAID: { tone: 'warning', Icon: Clock },
  PENDING: { tone: 'info', Icon: Hourglass },
  PARTIALLY_PAID: { tone: 'info', Icon: CircleDashed },
  PAID: { tone: 'success', Icon: CheckCircle2 },
  REFUNDED: { tone: 'neutral', Icon: RotateCcw },
};

const FULFILMENT: Record<string, { tone: Tone; Icon: LucideIcon }> = {
  NOT_STARTED: { tone: 'neutral', Icon: Package },
  PROCESSING: { tone: 'info', Icon: Package },
  SHIPPED: { tone: 'info', Icon: Truck },
  DELIVERED: { tone: 'success', Icon: PackageCheck },
  COMPLETED: { tone: 'success', Icon: CheckCircle2 },
  CANCELLED: { tone: 'danger', Icon: XCircle },
  DISPUTED: { tone: 'danger', Icon: AlertTriangle },
};

export function PaymentStatusChip({ status }: { status: string | null | undefined }) {
  const t = useTranslations('commerceBuyer.paymentStatus');
  const key = String(status ?? '').toUpperCase();
  const spec = PAYMENT[key];
  if (!spec) return null;
  return (
    <Chip tone={spec.tone} Icon={spec.Icon}>
      {t(key)}
    </Chip>
  );
}

export function FulfilmentChip({ status }: { status: string | null | undefined }) {
  const t = useTranslations('commerceBuyer.fulfilmentStatus');
  const key = String(status ?? '').toUpperCase();
  const spec = FULFILMENT[key];
  if (!spec) return null;
  return (
    <Chip tone={spec.tone} Icon={spec.Icon}>
      {t(key)}
    </Chip>
  );
}

export const PAYMENT_STATUS_KEYS = ['UNPAID', 'PENDING', 'PARTIALLY_PAID', 'PAID', 'REFUNDED'] as const;
