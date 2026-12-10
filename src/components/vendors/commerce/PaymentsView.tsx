'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useTranslations } from 'next-intl';
import { CreditCard } from 'lucide-react';
import { toast } from 'sonner';

import PageLoader from '@/components/custom/PageLoader';
import { EmptyState, ErrorState } from '@/components/feedback';
import { Field, FormSection } from '@/components/vendors/catalog';
import { VENDOR_BTN_PRIMARY, VENDOR_CARD, VENDOR_INPUT, VendorScreenHeading } from '@/components/vendors/shell';
import { MY_VENDOR_PAYMENT_SETTINGS, UPDATE_MY_VENDOR_PAYMENT_SETTINGS } from '@/services/gql/commerceVendor';
import type {
  MyVendorPaymentSettingsResponse,
  UpdateMyVendorPaymentSettingsResponse,
} from '@/services/gql/types/commerceVendor';

import { refusalFromThrown, refusalOf } from './outcome';
import { PaymentLinksEditor } from './PaymentLinksEditor';
import { useCommerceError } from './useCommerceError';

const INSTRUCTIONS_MAX = 1000;
const NOTE_MAX = 500;

type MethodKey = 'accept_platform' | 'accept_payment_link' | 'accept_pay_on_delivery' | 'accept_arrange_with_vendor';
const METHODS: { key: MethodKey; tKey: 'platform' | 'paymentLink' | 'payOnDelivery' | 'arrange' }[] = [
  { key: 'accept_platform', tKey: 'platform' },
  { key: 'accept_payment_link', tKey: 'paymentLink' },
  { key: 'accept_pay_on_delivery', tKey: 'payOnDelivery' },
  { key: 'accept_arrange_with_vendor', tKey: 'arrange' },
];

/** The vendor's Payments screen: which methods buyers may choose, instructions, store links. */
export function PaymentsView() {
  const t = useTranslations('vendors.payments');
  const commerceError = useCommerceError();
  const { data, loading, error, refetch } = useQuery<MyVendorPaymentSettingsResponse>(MY_VENDOR_PAYMENT_SETTINGS, {
    fetchPolicy: 'cache-and-network',
  });
  const [save, { loading: saving }] = useMutation<UpdateMyVendorPaymentSettingsResponse>(UPDATE_MY_VENDOR_PAYMENT_SETTINGS);

  const settings = data?.myVendorPaymentSettings ?? null;
  const [methods, setMethods] = useState<Record<MethodKey, boolean>>({
    accept_platform: true,
    accept_payment_link: false,
    accept_pay_on_delivery: false,
    accept_arrange_with_vendor: false,
  });
  const [instructions, setInstructions] = useState('');
  const [note, setNote] = useState('');
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!settings || ready) return;
    setMethods({
      accept_platform: settings.accept_platform,
      accept_payment_link: settings.accept_payment_link,
      accept_pay_on_delivery: settings.accept_pay_on_delivery,
      accept_arrange_with_vendor: settings.accept_arrange_with_vendor,
    });
    setInstructions(settings.instructions ?? '');
    setNote(settings.pay_on_delivery_note ?? '');
    setReady(true);
  }, [settings, ready]);

  const handleSave = async () => {
    if (saving) return;
    if (!Object.values(methods).some(Boolean)) {
      setProblem(t('atLeastOne'));
      return;
    }
    setProblem(null);
    try {
      const result = await save({
        variables: {
          input: {
            ...methods,
            instructions: instructions.trim() || null,
            pay_on_delivery_note: note.trim() || null,
          },
        },
      });
      const refusal = refusalOf(result, (d) => d.updateMyVendorPaymentSettings);
      if (refusal) {
        toast.error(commerceError(refusal, t('saveFailed')));
        return;
      }
      toast.success(t('saved'));
    } catch (err) {
      toast.error(commerceError(refusalFromThrown(err), t('saveFailed')));
    }
  };

  if (loading && !data) return <PageLoader />;

  if (error && !data) {
    return (
      <div className={VENDOR_CARD}>
        <ErrorState size="sm" title={t('loadFailedTitle')} description={t('loadFailedDescription')} retryLabel={t('retry')} onRetry={() => void refetch()} />
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="space-y-6">
        <VendorScreenHeading title={t('title')} subtitle={t('subtitle')} />
        <div className={VENDOR_CARD}>
          <EmptyState icon={CreditCard} size="sm" title={t('noVendorTitle')} description={t('noVendorDescription')} />
        </div>
      </div>
    );
  }

  const showInstructions = methods.accept_payment_link || methods.accept_arrange_with_vendor;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <VendorScreenHeading title={t('title')} subtitle={t('subtitle')} />

      <FormSection title={t('methodsTitle')} description={t('methodsDescription')}>
        <fieldset className="space-y-3">
          <legend className="sr-only">{t('methodsTitle')}</legend>
          {METHODS.map(({ key, tKey }) => (
            <label
              key={key}
              htmlFor={`method-${key}`}
              className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border-subtle p-3 hover:bg-surface-subtle has-[:checked]:bg-surface-brand-light/40 sm:p-4"
            >
              <input
                id={`method-${key}`}
                type="checkbox"
                checked={methods[key]}
                onChange={(e) => {
                  setMethods((prev) => ({ ...prev, [key]: e.target.checked }));
                  setProblem(null);
                }}
                aria-describedby={`method-${key}-desc`}
                className="mt-0.5 size-5 shrink-0"
              />
              <span className="min-w-0">
                <span className="block text-base font-medium text-text-primary">{t(`methods.${tKey}.title`)}</span>
                <span id={`method-${key}-desc`} className="mt-0.5 block text-sm text-text-secondary">
                  {t(`methods.${tKey}.description`)}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        {problem ? (
          <p role="alert" className="text-sm text-text-danger">
            {problem}
          </p>
        ) : null}
        <p className="rounded-xl bg-surface-subtle p-3 text-sm text-text-secondary">{t('offPlatformNotice')}</p>
      </FormSection>

      <FormSection title={t('instructionsTitle')} description={t('instructionsDescription')}>
        <Field id="pay-instructions" label={t('instructions')} hint={t('counter', { count: instructions.length, max: INSTRUCTIONS_MAX })}>
          <textarea
            id="pay-instructions"
            value={instructions}
            maxLength={INSTRUCTIONS_MAX}
            rows={4}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder={t('instructionsPlaceholder')}
            className={VENDOR_INPUT}
          />
        </Field>
        {!showInstructions && instructions.trim() ? <p className="text-xs text-text-secondary">{t('instructionsOnlyShownWhen')}</p> : null}
        <Field id="pay-pod-note" label={t('podNote')} hint={t('counter', { count: note.length, max: NOTE_MAX })}>
          <textarea
            id="pay-pod-note"
            value={note}
            maxLength={NOTE_MAX}
            rows={2}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('podNotePlaceholder')}
            className={VENDOR_INPUT}
          />
        </Field>
        <div className="flex justify-end">
          <button type="button" onClick={() => void handleSave()} disabled={saving} className={VENDOR_BTN_PRIMARY}>
            {saving ? t('saving') : t('save')}
          </button>
        </div>
      </FormSection>

      <FormSection title={t('linksTitle')} description={t('linksDescription')}>
        <PaymentLinksEditor scope="STORE" links={settings.store_links ?? []} onChanged={() => void refetch()} />
      </FormSection>
    </div>
  );
}
