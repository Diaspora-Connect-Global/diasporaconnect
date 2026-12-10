'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation } from '@apollo/client/react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { REPORT_ORDER_PAYMENT } from '@/services/gql/commerce';
import type { CommerceOrder, OrderPaymentKind, ReportOrderPaymentData, ReportOrderPaymentInput } from '@/services/gql/types/commerce';
import { useCommerceErrorText } from './errors';
import { minorToMajorText, money, newIdempotencyKey, parseMajorToMinor } from './format';

const SILENT = { context: { silentErrors: true } } as const;
const KINDS: OrderPaymentKind[] = ['FULL', 'DEPOSIT', 'BALANCE', 'PARTIAL'];
const FIELD =
  'w-full min-h-11 rounded-lg border border-border-subtle bg-surface-default px-3 py-2 text-base text-text-primary focus:outline-none focus:ring-2 focus:ring-border-brand md:text-sm';
const BTN_PRIMARY =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-surface-brand px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand focus-visible:ring-offset-2';
const BTN_SECONDARY =
  'inline-flex min-h-11 items-center justify-center rounded-full border border-border-subtle bg-surface-default px-5 text-sm font-semibold text-text-primary hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand';

/** Sensible first guess for what the buyer is reporting; always editable. */
function defaultKind(order: CommerceOrder): OrderPaymentKind {
  const paid = order.amount_paid_minor ?? 0;
  if (order.order_kind === 'PRE_ORDER') return paid > 0 ? 'BALANCE' : (order.deposit_due_minor ?? 0) > 0 ? 'DEPOSIT' : 'FULL';
  return paid > 0 ? 'BALANCE' : 'FULL';
}

function defaultAmount(order: CommerceOrder, kind: OrderPaymentKind): number {
  const outstanding = order.outstanding_minor ?? Math.max(0, order.total_amount - (order.amount_paid_minor ?? 0));
  if (kind === 'DEPOSIT' && (order.deposit_due_minor ?? 0) > 0) return Math.min(outstanding, order.deposit_due_minor ?? outstanding);
  return outstanding;
}

/** "I've paid": the buyer tells the seller about a payment made outside DiaspoPlug. It counts only once the seller confirms it. */
export function ReportPaymentDialog({
  order,
  open,
  onOpenChange,
  onReported,
}: {
  order: CommerceOrder;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReported: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-md overflow-y-auto p-4 sm:p-6">
        {open && <Body order={order} onClose={() => onOpenChange(false)} onReported={onReported} />}
      </DialogContent>
    </Dialog>
  );
}

function Body({ order, onClose, onReported }: { order: CommerceOrder; onClose: () => void; onReported: () => void }) {
  const t = useTranslations('commerceBuyer.report');
  const tk = useTranslations('commerceBuyer.kind');
  const locale = useLocale();
  const errorText = useCommerceErrorText();
  const [report, { loading }] = useMutation<ReportOrderPaymentData>(REPORT_ORDER_PAYMENT, SILENT);
  // One key for the dialog's whole life: a double click or a retry after a dropped answer records one report.
  const [key] = useState(() => newIdempotencyKey());
  const outstanding = order.outstanding_minor ?? Math.max(0, order.total_amount - (order.amount_paid_minor ?? 0));
  const [kind, setKind] = useState<OrderPaymentKind>(() => defaultKind(order));
  const [amountText, setAmountText] = useState(() => minorToMajorText(defaultAmount(order, defaultKind(order))));
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const amount = parseMajorToMinor(amountText);
  const amountError = amount == null ? t('amountInvalid') : amount > outstanding ? t('amountTooHigh', { max: money(outstanding, order.currency, locale) }) : null;

  const submit = async () => {
    if (amountError || amount == null || loading) return;
    setError(null);
    const input: ReportOrderPaymentInput = {
      order_id: order.id,
      amount_minor: amount,
      kind,
      reference: reference.trim() || undefined,
      note: note.trim() || undefined,
      idempotency_key: key,
    };
    try {
      const { data, error: err } = await report({ variables: { input } });
      if (err || !data?.reportOrderPayment?.success) {
        setError(errorText(err, 'paymentReport'));
        return;
      }
      toast.success(t('sent'));
      onReported();
      onClose();
    } catch (e) {
      setError(errorText(e, 'paymentReport'));
    }
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="space-y-4"
    >
      <DialogHeader>
        <DialogTitle className="text-lg">{t('title')}</DialogTitle>
        <DialogDescription>{t('intro')}</DialogDescription>
      </DialogHeader>

      <div>
        <label htmlFor="rp-amount" className="mb-1 block text-sm font-semibold text-text-primary">
          {t('amount', { currency: order.currency })}
        </label>
        <input
          id="rp-amount"
          inputMode="decimal"
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
          aria-invalid={Boolean(amountError)}
          aria-describedby="rp-amount-help"
          className={FIELD}
        />
        <p id="rp-amount-help" className={`mt-1 text-xs ${amountError ? 'text-text-danger' : 'text-text-secondary'}`}>
          {amountError ?? t('outstanding', { amount: money(outstanding, order.currency, locale) })}
        </p>
      </div>

      <div>
        <label htmlFor="rp-kind" className="mb-1 block text-sm font-semibold text-text-primary">
          {t('kind')}
        </label>
        <select id="rp-kind" value={kind} onChange={(e) => setKind(e.target.value as OrderPaymentKind)} className={FIELD}>
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {tk(k)}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="rp-ref" className="mb-1 block text-sm font-semibold text-text-primary">
          {t('reference')}
        </label>
        <input id="rp-ref" maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} className={FIELD} />
        <p className="mt-1 text-xs text-text-secondary">{t('referenceHelp')}</p>
      </div>

      <div>
        <label htmlFor="rp-note" className="mb-1 block text-sm font-semibold text-text-primary">
          {t('note')}
        </label>
        <textarea id="rp-note" maxLength={500} rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={FIELD} />
      </div>

      <p className="rounded-xl bg-surface-subtle p-3 text-sm text-text-primary">{t('countsAfter')}</p>

      {error && (
        <p role="alert" className="rounded-xl bg-surface-danger p-3 text-sm text-text-danger" data-testid="report-error">
          {error}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} className={BTN_SECONDARY}>
          {t('cancel')}
        </button>
        <button type="submit" disabled={loading || Boolean(amountError)} className={BTN_PRIMARY} data-testid="report-submit">
          {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {t('send')}
        </button>
      </div>
    </form>
  );
}
