'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@apollo/client/react';
import { CheckCircle2, Hourglass, ShieldCheck, XCircle } from 'lucide-react';
import { GET_ORDER_COMMERCE } from '@/services/gql/commerce';
import type { CommerceGetOrderData, CommerceOrder, OrderPayment } from '@/services/gql/types/commerce';
import { ExternalPaymentLink } from './ExternalPaymentLink';
import { longDate, money } from './format';

/** One payment row's label: who vouches for it (spec 3.3). Text + icon, never colour alone. */
function PaymentRow({ payment, locale }: { payment: OrderPayment; locale: string }) {
  const t = useTranslations('commerceBuyer.history');
  const tk = useTranslations('commerceBuyer.kind');
  let label: string;
  let Icon = CheckCircle2;
  let tone = 'bg-surface-success text-text-success';
  if (payment.status === 'REPORTED') {
    label = t('waiting');
    Icon = Hourglass;
    tone = 'bg-surface-info text-text-info';
  } else if (payment.status === 'REJECTED') {
    label = t('rejected');
    Icon = XCircle;
    tone = 'bg-surface-danger text-text-danger';
  } else if (payment.status === 'VOIDED') {
    label = t('voided');
    Icon = XCircle;
    tone = 'bg-surface-subtle text-text-secondary';
  } else if (payment.verification === 'PROVIDER_VERIFIED') {
    label = t('providerVerified');
    Icon = ShieldCheck;
  } else {
    label = t('sellerConfirmed');
  }
  const kind = ['FULL', 'DEPOSIT', 'BALANCE', 'PARTIAL'].includes(payment.kind) ? tk(payment.kind as 'FULL') : null;
  const date = longDate(payment.decided_at ?? payment.reported_at ?? payment.created_at, locale);
  const counted = payment.status === 'CONFIRMED';
  return (
    <li className="rounded-xl bg-surface-subtle p-3 text-sm" data-testid="payment-row" data-status={payment.status}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>
          <Icon className="size-3.5" aria-hidden />
          {label}
        </span>
        <span className={`font-semibold ${counted ? 'text-text-primary' : 'text-text-secondary'}`}>
          {money(payment.amount_minor, payment.currency, locale)}
        </span>
      </div>
      <p className="mt-1 text-xs text-text-secondary">{[kind, date].filter(Boolean).join(' · ')}</p>
      {payment.reference && <p className="mt-1 break-words text-xs text-text-secondary [overflow-wrap:anywhere]">{t('reference', { reference: payment.reference })}</p>}
      {payment.decision_reason && (payment.status === 'REJECTED' || payment.status === 'VOIDED') && (
        <p className="mt-1 break-words text-xs text-text-primary">{t('reason', { reason: payment.decision_reason })}</p>
      )}
    </li>
  );
}

/**
 * The expandable payment section of one order: how much is paid and due, the agreed terms, where to
 * pay (instructions, links) and the payment history. Loads the order's detail only when opened.
 */
export function OrderPaymentPanel({ order }: { order: CommerceOrder }) {
  const t = useTranslations('commerceBuyer.panel');
  const locale = useLocale();
  const { data, loading, error } = useQuery<CommerceGetOrderData>(GET_ORDER_COMMERCE, {
    variables: { order_id: order.id },
    fetchPolicy: 'cache-and-network',
    context: { silentErrors: true },
  });
  const detail = data?.getMarketplaceOrder?.order ?? null;
  const o = detail ?? order;
  const payments = detail?.payments ?? [];
  const links = detail?.payment_links ?? [];
  const offPlatform = o.payment_method && o.payment_method !== 'PLATFORM';
  const terms = o.payment_terms;
  const balanceDue = longDate(o.balance_due_at, locale);

  return (
    <div className="mt-3 space-y-4 border-t border-border-subtle pt-3" data-testid="order-payment-panel" aria-busy={loading && !detail}>
      {o.amount_paid_minor != null && (
        <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div className="flex justify-between gap-3">
            <dt className="text-text-secondary">{t('total')}</dt>
            <dd className="font-semibold text-text-primary">{money(o.total_amount, o.currency, locale)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-text-secondary">{t('paid')}</dt>
            <dd className="font-semibold text-text-primary">{money(o.amount_paid_minor, o.currency, locale)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-text-secondary">{t('outstanding')}</dt>
            <dd className="font-semibold text-text-primary">{money(o.outstanding_minor ?? Math.max(0, o.total_amount - o.amount_paid_minor), o.currency, locale)}</dd>
          </div>
          {(o.deposit_due_minor ?? 0) > 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-text-secondary">{t('depositDue')}</dt>
              <dd className="font-semibold text-text-primary">{money(o.deposit_due_minor, o.currency, locale)}</dd>
            </div>
          )}
          {o.order_kind === 'PRE_ORDER' && (
            <div className="flex justify-between gap-3">
              <dt className="text-text-secondary">{t('balanceDue')}</dt>
              <dd className="font-semibold text-text-primary">
                {balanceDue ?? (terms?.balance_due_mode === 'DAYS_AFTER_LAUNCH' ? t('daysAfterLaunch', { days: terms.balance_due_days ?? 7 }) : t('afterLaunch'))}
              </dd>
            </div>
          )}
        </dl>
      )}

      {o.order_kind === 'PRE_ORDER' && terms && (
        <div className="space-y-1 text-sm">
          <p className="font-semibold text-text-primary">{t('terms')}</p>
          {terms.deposit_refundable != null && <p className="text-text-primary">{terms.deposit_refundable ? t('depositRefundable') : t('depositNonRefundable')}</p>}
          {terms.cancellation_terms && <p className="whitespace-pre-wrap break-words text-text-secondary">{terms.cancellation_terms}</p>}
          {longDate(terms.expected_release_at, locale) && <p className="text-text-secondary">{t('expected', { date: longDate(terms.expected_release_at, locale) ?? '' })}</p>}
        </div>
      )}

      {offPlatform && (detail?.payment_instructions || detail?.pay_on_delivery_note) && (
        <div className="text-sm">
          <p className="font-semibold text-text-primary">{t('howToPay')}</p>
          {o.payment_method === 'PAY_ON_DELIVERY' ? (
            <p className="mt-1 whitespace-pre-wrap break-words text-text-primary">{detail?.pay_on_delivery_note || t('payOnDeliveryDefault')}</p>
          ) : (
            detail?.payment_instructions && <p className="mt-1 whitespace-pre-wrap break-words text-text-primary">{detail.payment_instructions}</p>
          )}
        </div>
      )}

      {links.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold text-text-primary">{t('links')}</p>
          <ul className="space-y-2">
            {links.map((l) => (
              <li key={l.id}>
                <ExternalPaymentLink link={l} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {o.tracking?.tracking_code && (
        <p className="text-sm text-text-secondary">
          {t('tracking', { carrier: o.tracking.carrier ?? '', code: o.tracking.tracking_code })}
        </p>
      )}

      <div>
        <p className="mb-2 text-sm font-semibold text-text-primary">{t('history')}</p>
        {error && !detail ? (
          <p className="text-sm text-text-secondary">{t('loadFailed')}</p>
        ) : payments.length === 0 ? (
          <p className="text-sm text-text-secondary">{loading && !detail ? t('loading') : t('noPayments')}</p>
        ) : (
          <ul className="space-y-2">
            {payments.map((p) => (
              <PaymentRow key={p.id} payment={p} locale={locale} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
