'use client';

import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useLocale, useTranslations } from 'next-intl';
import { Hourglass, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import {
  CANCEL_VENDOR_OFFERING_CHANGE,
  REQUEST_VENDOR_OFFERING_CHANGE,
  type MyVendorBusiness,
  type VendorOffering,
  type VendorOfferingChangeRequest,
} from '@/services/gql/vendorVerification';

import { serverMessage } from '../lib';
import { VENDOR_BTN_PRIMARY, VENDOR_BTN_SECONDARY, VENDOR_CARD, VENDOR_CARD_PAD, VENDOR_INPUT, VENDOR_LABEL } from '../shell/vendorUi';

const OFFERINGS: VendorOffering[] = ['PRODUCTS', 'SERVICES', 'BOTH'];
const REASON_MAX = 500;

/** What the vendor offers today, a request to change it, or the pending request with a Cancel button. */
export function OfferingSection({ business, onChanged }: { business: MyVendorBusiness; onChanged: () => Promise<unknown> }) {
  const t = useTranslations('vendors.business.offering');
  const locale = useLocale();
  const [choice, setChoice] = useState<VendorOffering | ''>('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [request, { loading: requesting }] = useMutation<{ requestVendorOfferingChange: VendorOfferingChangeRequest }>(REQUEST_VENDOR_OFFERING_CHANGE);
  const [cancel, { loading: cancelling }] = useMutation<{ cancelVendorOfferingChange: boolean }>(CANCEL_VENDOR_OFFERING_CHANGE);

  const pending = business.pendingOfferingChange?.status === 'PENDING' ? business.pendingOfferingChange : null;
  const label = (o: VendorOffering) => t(`names.${o}`);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!choice) {
      setError(t('chooseOne'));
      return;
    }
    try {
      const res = await request({ variables: { offering: choice, reason: reason.trim() || null }, context: { silentErrors: true } });
      if (!res.data?.requestVendorOfferingChange) {
        setError(serverMessage(res.error) ?? t('requestFailed'));
        return;
      }
      toast.success(t('requested'));
      setChoice('');
      setReason('');
      await onChanged();
    } catch {
      setError(t('requestFailed'));
    }
  }

  async function onCancel() {
    setError(null);
    try {
      const res = await cancel({ context: { silentErrors: true } });
      if (!res.data?.cancelVendorOfferingChange) {
        setError(serverMessage(res.error) ?? t('cancelFailed'));
        return;
      }
      toast.success(t('cancelled'));
      await onChanged();
    } catch {
      setError(t('cancelFailed'));
    }
  }

  return (
    <section id="offering" aria-labelledby="offering-title" tabIndex={-1} className={`${VENDOR_CARD} ${VENDOR_CARD_PAD} scroll-mt-4 space-y-4`}>
      <div>
        <h2 id="offering-title" className="text-lg font-semibold text-text-primary sm:text-xl">{t('title')}</h2>
        <p className="mt-1 text-sm text-text-secondary">{t('intro')}</p>
      </div>

      <p className="text-sm text-text-primary" data-testid="current-offering">
        {t('current')} <strong className="font-semibold">{label(business.offering)}</strong>
      </p>

      {pending ? (
        <div data-testid="pending-offering" className="space-y-3 rounded-xl bg-surface-info p-4 text-text-info">
          <p className="flex items-start gap-2 text-sm font-semibold">
            <Hourglass className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{t('pendingTitle', { offering: label(pending.toOffering) })}</span>
          </p>
          <p className="text-sm">
            {t('pendingBody', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(pending.requestedAt)) })}
          </p>
          {pending.reason && <p className="break-words text-sm"><span className="font-semibold">{t('yourReason')}</span> {pending.reason}</p>}
          <button type="button" onClick={onCancel} disabled={cancelling} className={VENDOR_BTN_SECONDARY}>
            {cancelling && <Loader2 className="animate-spin" aria-hidden />}
            {t('cancelRequest')}
          </button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <fieldset>
            <legend className={VENDOR_LABEL}>{t('requestLegend')}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {OFFERINGS.filter((o) => o !== business.offering).map((o) => (
                <label key={o} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-text-brand ${choice === o ? 'border-border-brand bg-surface-brand-subtle' : 'border-border-subtle bg-surface-default'}`}>
                  <input type="radio" name="offering-choice" value={o} checked={choice === o} onChange={() => setChoice(o)} className="size-4 accent-[var(--color-surface-brand,#186682)]" />
                  <span className="min-w-0 break-words text-text-primary">{label(o)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor="offering-reason" className={VENDOR_LABEL}>
              {t('reason')} <span className="font-normal text-text-secondary">({t('optional')})</span>
            </label>
            <textarea id="offering-reason" rows={3} maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} className={`${VENDOR_INPUT} resize-y`} />
          </div>
          {error && <p role="alert" className="break-words rounded-lg bg-surface-danger p-3 text-sm text-text-danger">{error}</p>}
          <button type="submit" disabled={requesting} className={VENDOR_BTN_PRIMARY}>
            {requesting && <Loader2 className="animate-spin" aria-hidden />}
            {t('requestChange')}
          </button>
          <p className="text-xs text-text-secondary">{t('reviewNote')}</p>
        </form>
      )}
      {pending && error && <p role="alert" className="break-words rounded-lg bg-surface-danger p-3 text-sm text-text-danger">{error}</p>}
    </section>
  );
}
