'use client';

import { useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { Field } from '@/components/vendors/catalog';
import { StatusPill } from '@/components/vendors/orders/OrderStatusPill';
import {
  VENDOR_BTN_PRIMARY,
  VENDOR_BTN_SECONDARY,
  VENDOR_CARD,
  VENDOR_CARD_PAD,
  VENDOR_INPUT,
  VENDOR_SECTION_TITLE,
} from '@/components/vendors/shell';
import { formatMinorExact } from '@/lib/compensation';
import type { MarketplaceOrderPayment, PaymentKind, VendorOrderDetail } from '@/services/gql/types/commerceVendor';

import { ConfirmDialog } from './ConfirmDialog';
import { ExternalLink } from './ExternalLink';
import { minorToInput, parseMajorToMinor } from './money';
import { PaymentMethodChip, PaymentStatusPill } from './PaymentChips';
import { PaymentLinksEditor } from './PaymentLinksEditor';
import { useOrderActions } from './useOrderActions';

const REF_MAX = 120;
const NOTE_MAX = 500;
const REASON_MAX = 500;
const KINDS: PaymentKind[] = ['FULL', 'DEPOSIT', 'BALANCE', 'PARTIAL'];
const KNOWN_PAYMENT_STATUS = ['REPORTED', 'CONFIRMED', 'REJECTED', 'VOIDED'];
const ROW_TONE = { REPORTED: 'warning', CONFIRMED: 'success', REJECTED: 'danger', VOIDED: 'neutral' } as const;

type Dialog = { type: 'record' } | { type: 'markPaid' } | { type: 'reject'; id: string } | { type: 'void'; id: string } | { type: 'refund' } | null;

/** One key per dialog opening: a retry of the same attempt reuses it, so a double click records one payment. */
function newKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

interface Props {
  order: VendorOrderDetail;
  onChanged: () => Promise<unknown> | void;
}

/**
 * Payment panel on the vendor's order screen. Every amount, status and verification label comes
 * from the server. Recording / confirming / voiding is offered only for off-platform orders:
 * DiaspoPlug checkout payments are verified by the payment provider and never edited here.
 */
export function OrderPaymentPanel({ order, onChanged }: Props) {
  const t = useTranslations('vendors.orders.payment');
  const locale = useLocale();
  const actions = useOrderActions(order.id, onChanged);

  const offPlatform = Boolean(order.payment_method) && order.payment_method !== 'PLATFORM';
  const currency = order.currency ?? 'GHS';
  const total = order.total_amount ?? 0;
  const paid = order.amount_paid_minor ?? 0;
  const outstanding = order.outstanding_minor ?? Math.max(0, total - paid);
  const money = (minor: number) => formatMinorExact(minor, currency, locale);
  const date = (iso?: string | null, time = false) =>
    iso
      ? new Date(iso).toLocaleString(locale, time ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', year: 'numeric' })
      : '';

  const [dialog, setDialog] = useState<Dialog>(null);
  const key = useRef(newKey());
  const [amount, setAmount] = useState('');
  const [kind, setKind] = useState<PaymentKind>('FULL');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);

  const defaultKind = (): PaymentKind => (paid > 0 ? 'BALANCE' : (order.deposit_due_minor ?? 0) > 0 && outstanding > (order.deposit_due_minor ?? 0) ? 'DEPOSIT' : 'FULL');

  const open = (d: Dialog) => {
    key.current = newKey();
    setReason('');
    setNote('');
    setReference('');
    setAmountError(null);
    if (d?.type === 'record') {
      setAmount(minorToInput(outstanding));
      setKind(defaultKind());
    }
    setDialog(d);
  };
  const close = () => setDialog(null);

  const finish = async (ok: Promise<boolean>) => {
    if (await ok) close();
  };

  const submitRecord = () => {
    const minor = parseMajorToMinor(amount);
    if (!minor || minor <= 0) return setAmountError(t('errors.amount'));
    if (minor > outstanding) return setAmountError(t('errors.exceeds', { max: money(outstanding) }));
    setAmountError(null);
    void finish(actions.recordPayment({ amountMinor: minor, kind, reference: reference.trim(), note: note.trim(), idempotencyKey: key.current }));
  };

  const payments = order.payments ?? [];
  const otherLinks = (order.payment_links ?? []).filter((l) => l.scope !== 'ORDER');
  const orderLinks = (order.payment_links ?? []).filter((l) => l.scope === 'ORDER');
  const terms = order.payment_terms;
  const isPreorder = order.order_kind === 'PRE_ORDER';
  const canRecord = offPlatform && outstanding > 0 && order.status !== 'CANCELLED' && order.status !== 'REFUNDED';
  const canRefund = offPlatform && order.status === 'CANCELLED' && paid > 0;

  const verificationText = (p: MarketplaceOrderPayment): string | null => {
    if (p.status === 'REPORTED') return t('verification.reported');
    if (p.verification === 'PROVIDER_VERIFIED') return t('verification.provider');
    if (p.verification === 'VENDOR_CONFIRMED') return t('verification.vendor');
    return null;
  };

  return (
    <section className={`${VENDOR_CARD} ${VENDOR_CARD_PAD} space-y-5`} aria-labelledby="order-payment-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="order-payment-title" className={VENDOR_SECTION_TITLE}>
          {t('title')}
        </h2>
        <div className="flex flex-wrap gap-1.5">
          <PaymentMethodChip method={order.payment_method} />
          <PaymentStatusPill status={order.payment_status} />
        </div>
      </div>

      {order.payment_method === 'PLATFORM' ? <p className="rounded-xl bg-surface-subtle p-3 text-sm text-text-secondary">{t('platformNote')}</p> : null}
      {offPlatform ? <p className="rounded-xl bg-surface-subtle p-3 text-sm text-text-secondary">{t('offPlatformNote')}</p> : null}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <dt className="text-xs text-text-secondary">{t('total')}</dt>
          <dd className="text-base font-semibold text-text-primary">{money(total)}</dd>
        </div>
        <div>
          <dt className="text-xs text-text-secondary">{t('paid')}</dt>
          <dd className="text-base font-semibold text-text-primary">{money(paid)}</dd>
        </div>
        <div>
          <dt className="text-xs text-text-secondary">{t('outstanding')}</dt>
          <dd className="text-base font-semibold text-text-primary">{money(outstanding)}</dd>
        </div>
        {(order.deposit_due_minor ?? 0) > 0 ? (
          <div>
            <dt className="text-xs text-text-secondary">{t('depositDue')}</dt>
            <dd className="text-base font-semibold text-text-primary">{money(order.deposit_due_minor ?? 0)}</dd>
          </div>
        ) : null}
        {order.balance_due_at ? (
          <div>
            <dt className="text-xs text-text-secondary">{t('balanceDue')}</dt>
            <dd className="text-base font-semibold text-text-primary">{date(order.balance_due_at)}</dd>
          </div>
        ) : isPreorder && terms?.balance_due_mode === 'DAYS_AFTER_LAUNCH' ? (
          <div>
            <dt className="text-xs text-text-secondary">{t('balanceDue')}</dt>
            <dd className="text-base font-semibold text-text-primary">{t('daysAfterLaunch', { days: terms.balance_due_days ?? 0 })}</dd>
          </div>
        ) : null}
      </dl>

      {isPreorder ? (
        <div className="space-y-1 rounded-xl border border-border-subtle p-3 text-sm">
          <p className="font-medium text-text-primary">
            {order.price_tier === 'DEPOSIT' ? t('tier.DEPOSIT') : order.price_tier === 'EARLY_ACCESS' ? t('tier.EARLY_ACCESS') : t('tier.OTHER')}
            {terms?.tier_price_minor != null ? ` · ${t('tierPrice', { price: money(terms.tier_price_minor) })}` : ''}
          </p>
          {terms?.deposit_refundable != null ? <p className="text-text-secondary">{terms.deposit_refundable ? t('terms.refundable') : t('terms.nonRefundable')}</p> : null}
          {terms?.expected_release_at ? <p className="text-text-secondary">{t('terms.expected', { date: date(terms.expected_release_at) })}</p> : null}
          {terms?.cancellation_terms ? <p className="whitespace-pre-wrap break-words text-text-secondary">{terms.cancellation_terms}</p> : null}
          {!order.preorder_converted_at ? <p className="text-text-secondary">{t('notLaunchedYet')}</p> : null}
        </div>
      ) : null}

      <div>
        <h3 className="mb-2 text-sm font-medium text-text-primary">{t('history')}</h3>
        {payments.length === 0 ? (
          <p className="text-sm text-text-secondary">{t('noPayments')}</p>
        ) : (
          <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
            {payments.map((p) => {
              const tone = ROW_TONE[p.status as keyof typeof ROW_TONE] ?? 'neutral';
              const verification = verificationText(p);
              const canDecide = offPlatform && p.status === 'REPORTED';
              const canVoid = offPlatform && p.status === 'CONFIRMED' && p.verification === 'VENDOR_CONFIRMED';
              return (
                <li key={p.id} className="space-y-2 p-3 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-base font-semibold text-text-primary">
                      {formatMinorExact(p.amount_minor, p.currency || currency, locale)}
                      <span className="ml-2 text-sm font-normal text-text-secondary">{KINDS.includes(p.kind as PaymentKind) ? t(`kind.${p.kind}`) : t('kind.PARTIAL')}</span>
                    </p>
                    <StatusPill tone={tone}>{KNOWN_PAYMENT_STATUS.includes(p.status) ? t(`rowStatus.${p.status}`) : t('rowStatus.UNKNOWN')}</StatusPill>
                  </div>
                  {verification ? <p className="text-sm text-text-secondary">{verification}</p> : null}
                  <p className="text-xs text-text-secondary">{date(p.reported_at ?? p.created_at, true)}</p>
                  {p.reference ? <p className="break-words text-sm text-text-primary">{t('reference', { value: p.reference })}</p> : null}
                  {p.note ? <p className="whitespace-pre-wrap break-words text-sm text-text-secondary">{p.note}</p> : null}
                  {p.decision_reason ? <p className="break-words text-sm text-text-secondary">{t('reason', { value: p.decision_reason })}</p> : null}
                  {canDecide || canVoid ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {canDecide ? (
                        <>
                          <button type="button" className={VENDOR_BTN_PRIMARY} disabled={actions.busy} onClick={() => void actions.confirmPayment(p.id)}>
                            {t('confirm')}
                          </button>
                          <button type="button" className={VENDOR_BTN_SECONDARY} disabled={actions.busy} onClick={() => open({ type: 'reject', id: p.id })}>
                            {t('reject')}
                          </button>
                        </>
                      ) : null}
                      {canVoid ? (
                        <button type="button" className={VENDOR_BTN_SECONDARY} disabled={actions.busy} onClick={() => open({ type: 'void', id: p.id })}>
                          {t('void')}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {canRecord || canRefund ? (
        <div className="flex flex-wrap gap-2">
          {canRecord ? (
            <>
              <button type="button" className={VENDOR_BTN_PRIMARY} disabled={actions.busy} onClick={() => open({ type: 'markPaid' })}>
                {t('markPaid')}
              </button>
              <button type="button" className={VENDOR_BTN_SECONDARY} disabled={actions.busy} onClick={() => open({ type: 'record' })}>
                {t('record')}
              </button>
            </>
          ) : null}
          {canRefund ? (
            <button type="button" className={VENDOR_BTN_SECONDARY} disabled={actions.busy} onClick={() => open({ type: 'refund' })}>
              {t('markRefunded')}
            </button>
          ) : null}
        </div>
      ) : null}

      {offPlatform ? (
        <div className="space-y-3 border-t border-border-subtle pt-4">
          <h3 className="text-sm font-medium text-text-primary">{t('linksTitle')}</h3>
          <p className="text-sm text-text-secondary">{t('linksHint')}</p>
          {otherLinks.length > 0 ? (
            <ul className="space-y-1">
              {otherLinks.map((l) => (
                <li key={l.id}>
                  <ExternalLink url={l.url} host={l.host}>
                    {l.label}
                  </ExternalLink>
                </li>
              ))}
            </ul>
          ) : null}
          <PaymentLinksEditor scope="ORDER" orderId={order.id} links={orderLinks} onChanged={() => void onChanged()} />
        </div>
      ) : null}

      {/* Record a payment */}
      <ConfirmDialog
        open={dialog?.type === 'record'}
        title={t('recordDialog.title')}
        description={t('recordDialog.description')}
        confirmLabel={actions.busy ? t('saving') : t('recordDialog.confirm')}
        cancelLabel={t('cancel')}
        busy={actions.busy}
        onCancel={close}
        onConfirm={submitRecord}
      >
        <div className="space-y-3">
          <Field id="rec-amount" label={t('recordDialog.amount', { currency })} error={amountError ?? undefined} hint={t('recordDialog.amountHint', { max: money(outstanding) })}>
            <input
              id="rec-amount"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-invalid={Boolean(amountError)}
              aria-describedby={amountError ? 'rec-amount-error' : undefined}
              className={VENDOR_INPUT}
            />
          </Field>
          <Field id="rec-kind" label={t('recordDialog.kind')}>
            <select id="rec-kind" value={kind} onChange={(e) => setKind(e.target.value as PaymentKind)} className={VENDOR_INPUT}>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`kind.${k}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field id="rec-ref" label={t('recordDialog.reference')} hint={t('optional')}>
            <input id="rec-ref" type="text" value={reference} maxLength={REF_MAX} onChange={(e) => setReference(e.target.value)} className={VENDOR_INPUT} />
          </Field>
          <Field id="rec-note" label={t('recordDialog.note')} hint={t('optional')}>
            <textarea id="rec-note" value={note} maxLength={NOTE_MAX} rows={2} onChange={(e) => setNote(e.target.value)} className={VENDOR_INPUT} />
          </Field>
        </div>
      </ConfirmDialog>

      {/* Mark as paid: records the outstanding amount */}
      <ConfirmDialog
        open={dialog?.type === 'markPaid'}
        title={t('markPaidDialog.title')}
        description={t('markPaidDialog.description', { amount: money(outstanding) })}
        confirmLabel={actions.busy ? t('saving') : t('markPaidDialog.confirm')}
        cancelLabel={t('cancel')}
        busy={actions.busy}
        onCancel={close}
        onConfirm={() => void finish(actions.recordPayment({ amountMinor: outstanding, kind: paid > 0 ? 'BALANCE' : 'FULL', idempotencyKey: key.current }))}
      />

      {/* Reject a reported payment (reason required) */}
      <ConfirmDialog
        open={dialog?.type === 'reject'}
        title={t('rejectDialog.title')}
        description={t('rejectDialog.description')}
        confirmLabel={actions.busy ? t('saving') : t('rejectDialog.confirm')}
        cancelLabel={t('cancel')}
        busy={actions.busy}
        danger
        confirmDisabled={!reason.trim()}
        onCancel={close}
        onConfirm={() => dialog?.type === 'reject' && void finish(actions.rejectPayment(dialog.id, reason.trim()))}
      >
        <Field id="reject-reason" label={t('reasonLabel')} hint={t('required')}>
          <textarea id="reject-reason" value={reason} maxLength={REASON_MAX} rows={3} onChange={(e) => setReason(e.target.value)} className={VENDOR_INPUT} />
        </Field>
      </ConfirmDialog>

      {/* Void a payment confirmed by mistake (reason required) */}
      <ConfirmDialog
        open={dialog?.type === 'void'}
        title={t('voidDialog.title')}
        description={t('voidDialog.description')}
        confirmLabel={actions.busy ? t('saving') : t('voidDialog.confirm')}
        cancelLabel={t('cancel')}
        busy={actions.busy}
        danger
        confirmDisabled={!reason.trim()}
        onCancel={close}
        onConfirm={() => dialog?.type === 'void' && void finish(actions.voidPayment(dialog.id, reason.trim()))}
      >
        <Field id="void-reason" label={t('reasonLabel')} hint={t('required')}>
          <textarea id="void-reason" value={reason} maxLength={REASON_MAX} rows={3} onChange={(e) => setReason(e.target.value)} className={VENDOR_INPUT} />
        </Field>
      </ConfirmDialog>

      {/* Mark a cancelled order as refunded */}
      <ConfirmDialog
        open={dialog?.type === 'refund'}
        title={t('refundDialog.title')}
        description={t('refundDialog.description', { amount: money(paid) })}
        confirmLabel={actions.busy ? t('saving') : t('refundDialog.confirm')}
        cancelLabel={t('cancel')}
        busy={actions.busy}
        onCancel={close}
        onConfirm={() => void finish(actions.markRefunded(note.trim()))}
      >
        <Field id="refund-note" label={t('refundDialog.note')} hint={t('optional')}>
          <textarea id="refund-note" value={note} maxLength={NOTE_MAX} rows={2} onChange={(e) => setNote(e.target.value)} className={VENDOR_INPUT} />
        </Field>
      </ConfirmDialog>
    </section>
  );
}
