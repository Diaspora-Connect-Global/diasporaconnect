'use client';

import { useId, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { Field, FormSection } from '@/components/vendors/catalog';
import { VENDOR_INPUT } from '@/components/vendors/shell';
import { formatMinorExact } from '@/lib/compensation';
import type { MarketplacePaymentLink } from '@/services/gql/types/commerceVendor';
import { cn } from '@/lib/utils';

import { PaymentLinksEditor } from './PaymentLinksEditor';
import { depositSplit, TERMS_MAX, type PreorderErrors, type PreorderFormState, type SaleType } from './preorderForm';

interface Props {
  state: PreorderFormState;
  onChange: (patch: Partial<PreorderFormState>) => void;
  errors: PreorderErrors;
  currency: string;
  locale: string;
  /** Editing an existing product (notify box and product links need a saved listing). */
  isEdit: boolean;
  /** The product already launched at retail: the sale type can no longer change. */
  launched?: boolean;
  productId?: string;
  productLinks?: MarketplacePaymentLink[];
  onLinksChanged?: () => void;
}

const SALE_TYPES: SaleType[] = ['NOW', 'COMING_SOON', 'PRE_ORDER'];

function Check({ id, checked, onChange, children, describedBy }: { id: string; checked: boolean; onChange: (v: boolean) => void; children: ReactNode; describedBy?: string }) {
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-text-primary">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby={describedBy} className="size-5 shrink-0" />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

function ErrorLine({ id, text }: { id: string; text?: string }) {
  return text ? (
    <p id={id} role="alert" className="mt-1 text-sm text-text-danger">
      {text}
    </p>
  ) : null;
}

/** Sale type choice plus the pre-order set-up. Shared by the add and edit product forms. */
export function SaleTypeSection({ state, onChange, errors, currency, locale, isEdit, launched, productId, productLinks, onLinksChanged }: Props) {
  const t = useTranslations('vendors.products.saleType');
  const uid = useId();
  const split = state.depEnabled ? depositSplit(state) : null;
  const money = (minor: number) => formatMinorExact(minor, currency, locale);

  if (launched) {
    return (
      <FormSection title={t('title')}>
        <p className="rounded-xl bg-surface-subtle p-3 text-sm text-text-secondary">{t('launchedNotice')}</p>
      </FormSection>
    );
  }

  const windowFields = (prefix: 'ea' | 'dep') => {
    const starts = prefix === 'ea' ? state.eaStarts : state.depStarts;
    const ends = prefix === 'ea' ? state.eaEnds : state.depEnds;
    const err = prefix === 'ea' ? errors.eaWindow : errors.depWindow;
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field id={`${uid}-${prefix}-starts`} label={t('opens')} hint={t('optional')}>
          <input
            id={`${uid}-${prefix}-starts`}
            type="datetime-local"
            value={starts}
            onChange={(e) => onChange(prefix === 'ea' ? { eaStarts: e.target.value } : { depStarts: e.target.value })}
            className={VENDOR_INPUT}
          />
        </Field>
        <Field id={`${uid}-${prefix}-ends`} label={t('closes')} hint={t('optional')} error={err}>
          <input
            id={`${uid}-${prefix}-ends`}
            type="datetime-local"
            value={ends}
            onChange={(e) => onChange(prefix === 'ea' ? { eaEnds: e.target.value } : { depEnds: e.target.value })}
            aria-invalid={Boolean(err)}
            aria-describedby={err ? `${uid}-${prefix}-ends-error` : undefined}
            className={VENDOR_INPUT}
          />
        </Field>
      </div>
    );
  };

  return (
    <FormSection title={t('title')} description={t('description')}>
      <fieldset>
        <legend className="mb-1.5 block text-sm font-medium text-text-primary">{t('choose')}</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {SALE_TYPES.map((type) => {
            const selected = state.saleType === type;
            return (
              <label
                key={type}
                htmlFor={`${uid}-type-${type}`}
                className={cn(
                  'flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors focus-within:ring-2 focus-within:ring-text-brand',
                  selected ? 'border-border-brand bg-surface-brand-light/40' : 'border-border-subtle hover:bg-surface-subtle',
                )}
              >
                <input
                  id={`${uid}-type-${type}`}
                  type="radio"
                  name={`${uid}-saleType`}
                  checked={selected}
                  onChange={() => onChange({ saleType: type })}
                  aria-describedby={`${uid}-type-${type}-desc`}
                  className="mt-0.5 size-5 shrink-0"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-text-primary">{t(`types.${type}.title`)}</span>
                  <span id={`${uid}-type-${type}-desc`} className="block text-xs text-text-secondary">
                    {t(`types.${type}.description`)}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {state.saleType === 'NOW' ? null : (
        <div className="space-y-5">
          <Field id={`${uid}-expected`} label={t('expectedRelease')} error={errors.expectedDate} hint={t('expectedReleaseHint')}>
            <input
              id={`${uid}-expected`}
              type="date"
              value={state.expectedDate}
              onChange={(e) => onChange({ expectedDate: e.target.value })}
              className={VENDOR_INPUT}
            />
          </Field>

          <ErrorLine id={`${uid}-tiers-error`} text={errors.tiers} />

          {/* Early access tier */}
          <section aria-labelledby={`${uid}-ea-title`} className="space-y-3 rounded-xl border border-border-subtle p-3 sm:p-4">
            <h3 id={`${uid}-ea-title`} className="text-base font-semibold text-text-primary">
              {t('earlyAccess.title')}
            </h3>
            <p className="text-sm text-text-secondary">{t('earlyAccess.description')}</p>
            <Check id={`${uid}-ea-enabled`} checked={state.eaEnabled} onChange={(v) => onChange({ eaEnabled: v })}>
              {t('earlyAccess.enable')}
            </Check>
            {state.eaEnabled ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field id={`${uid}-ea-price`} label={t('priceWithCurrency', { currency })} error={errors.eaPrice}>
                    <input
                      id={`${uid}-ea-price`}
                      type="text"
                      inputMode="decimal"
                      value={state.eaPrice}
                      onChange={(e) => onChange({ eaPrice: e.target.value })}
                      aria-invalid={Boolean(errors.eaPrice)}
                      aria-describedby={errors.eaPrice ? `${uid}-ea-price-error` : undefined}
                      className={VENDOR_INPUT}
                    />
                  </Field>
                  <Field id={`${uid}-ea-limit`} label={t('quantityLimit')} hint={t('optional')} error={errors.eaLimit}>
                    <input
                      id={`${uid}-ea-limit`}
                      type="number"
                      inputMode="numeric"
                      min="1"
                      step="1"
                      value={state.eaLimit}
                      onChange={(e) => onChange({ eaLimit: e.target.value })}
                      aria-invalid={Boolean(errors.eaLimit)}
                      aria-describedby={errors.eaLimit ? `${uid}-ea-limit-error` : undefined}
                      className={VENDOR_INPUT}
                    />
                  </Field>
                </div>
                {windowFields('ea')}
                <Check id={`${uid}-ea-waitlist`} checked={state.eaWaitlistOnly} onChange={(v) => onChange({ eaWaitlistOnly: v })}>
                  {t('earlyAccess.waitlistOnly')}
                </Check>
                <p className="text-xs text-text-secondary">{t('earlyAccess.payNote')}</p>
              </div>
            ) : null}
          </section>

          {/* Deposit tier */}
          <section aria-labelledby={`${uid}-dep-title`} className="space-y-3 rounded-xl border border-border-subtle p-3 sm:p-4">
            <h3 id={`${uid}-dep-title`} className="text-base font-semibold text-text-primary">
              {t('deposit.title')}
            </h3>
            <p className="text-sm text-text-secondary">{t('deposit.description')}</p>
            <Check id={`${uid}-dep-enabled`} checked={state.depEnabled} onChange={(v) => onChange({ depEnabled: v })}>
              {t('deposit.enable')}
            </Check>
            {state.depEnabled ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field id={`${uid}-dep-price`} label={t('deposit.totalPrice', { currency })} error={errors.depPrice}>
                    <input
                      id={`${uid}-dep-price`}
                      type="text"
                      inputMode="decimal"
                      value={state.depPrice}
                      onChange={(e) => onChange({ depPrice: e.target.value })}
                      aria-invalid={Boolean(errors.depPrice)}
                      aria-describedby={errors.depPrice ? `${uid}-dep-price-error` : undefined}
                      className={VENDOR_INPUT}
                    />
                  </Field>
                  <Field id={`${uid}-dep-limit`} label={t('quantityLimit')} hint={t('optional')} error={errors.depLimit}>
                    <input
                      id={`${uid}-dep-limit`}
                      type="number"
                      inputMode="numeric"
                      min="1"
                      step="1"
                      value={state.depLimit}
                      onChange={(e) => onChange({ depLimit: e.target.value })}
                      aria-invalid={Boolean(errors.depLimit)}
                      aria-describedby={errors.depLimit ? `${uid}-dep-limit-error` : undefined}
                      className={VENDOR_INPUT}
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field id={`${uid}-dep-mode`} label={t('deposit.mode')}>
                    <select id={`${uid}-dep-mode`} value={state.depMode} onChange={(e) => onChange({ depMode: e.target.value as 'FIXED' | 'PERCENT' })} className={VENDOR_INPUT}>
                      <option value="FIXED">{t('deposit.modeFixed')}</option>
                      <option value="PERCENT">{t('deposit.modePercent')}</option>
                    </select>
                  </Field>
                  {state.depMode === 'FIXED' ? (
                    <Field id={`${uid}-dep-fixed`} label={t('deposit.fixedAmount', { currency })} error={errors.depFixed}>
                      <input
                        id={`${uid}-dep-fixed`}
                        type="text"
                        inputMode="decimal"
                        value={state.depFixed}
                        onChange={(e) => onChange({ depFixed: e.target.value })}
                        aria-invalid={Boolean(errors.depFixed)}
                        aria-describedby={errors.depFixed ? `${uid}-dep-fixed-error` : undefined}
                        className={VENDOR_INPUT}
                      />
                    </Field>
                  ) : (
                    <Field id={`${uid}-dep-pct`} label={t('deposit.percent')} error={errors.depPercent}>
                      <input
                        id={`${uid}-dep-pct`}
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max="99"
                        step="1"
                        value={state.depPercent}
                        onChange={(e) => onChange({ depPercent: e.target.value })}
                        aria-invalid={Boolean(errors.depPercent)}
                        aria-describedby={errors.depPercent ? `${uid}-dep-pct-error` : undefined}
                        className={VENDOR_INPUT}
                      />
                    </Field>
                  )}
                </div>
                {windowFields('dep')}

                <p role="status" className="rounded-xl bg-surface-brand-light/40 p-3 text-sm text-text-primary">
                  {split ? t('deposit.preview', { deposit: money(split.deposit), balance: money(split.balance) }) : t('deposit.previewEmpty')}
                </p>
              </div>
            ) : null}
          </section>

          {/* Balance due */}
          <section aria-labelledby={`${uid}-bal-title`} className="space-y-3 rounded-xl border border-border-subtle p-3 sm:p-4">
            <h3 id={`${uid}-bal-title`} className="text-base font-semibold text-text-primary">
              {t('balance.title')}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field id={`${uid}-bal-mode`} label={t('balance.mode')}>
                <select id={`${uid}-bal-mode`} value={state.balanceMode} onChange={(e) => onChange({ balanceMode: e.target.value as 'FIXED_DATE' | 'DAYS_AFTER_LAUNCH' })} className={VENDOR_INPUT}>
                  <option value="DAYS_AFTER_LAUNCH">{t('balance.modeDays')}</option>
                  <option value="FIXED_DATE">{t('balance.modeDate')}</option>
                </select>
              </Field>
              {state.balanceMode === 'FIXED_DATE' ? (
                <Field id={`${uid}-bal-date`} label={t('balance.date')} error={errors.balanceDate}>
                  <input
                    id={`${uid}-bal-date`}
                    type="date"
                    value={state.balanceDate}
                    onChange={(e) => onChange({ balanceDate: e.target.value })}
                    aria-invalid={Boolean(errors.balanceDate)}
                    aria-describedby={errors.balanceDate ? `${uid}-bal-date-error` : undefined}
                    className={VENDOR_INPUT}
                  />
                </Field>
              ) : (
                <Field id={`${uid}-bal-days`} label={t('balance.days')} error={errors.balanceDays}>
                  <input
                    id={`${uid}-bal-days`}
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max="365"
                    step="1"
                    value={state.balanceDays}
                    onChange={(e) => onChange({ balanceDays: e.target.value })}
                    aria-invalid={Boolean(errors.balanceDays)}
                    aria-describedby={errors.balanceDays ? `${uid}-bal-days-error` : undefined}
                    className={VENDOR_INPUT}
                  />
                </Field>
              )}
            </div>
          </section>

          {/* Refund + terms */}
          <section aria-labelledby={`${uid}-ref-title`} className="space-y-3 rounded-xl border border-border-subtle p-3 sm:p-4">
            <h3 id={`${uid}-ref-title`} className="text-base font-semibold text-text-primary">
              {t('refund.title')}
            </h3>
            <Check id={`${uid}-refundable`} checked={state.refundable} onChange={(v) => onChange({ refundable: v })} describedBy={`${uid}-refundable-hint`}>
              {t('refund.refundable')}
            </Check>
            <p id={`${uid}-refundable-hint`} className="text-xs text-text-secondary">
              {state.refundable ? t('refund.refundableHint') : t('refund.nonRefundableWarning')}
            </p>
            <Field id={`${uid}-terms`} label={t('refund.terms')} error={errors.terms} hint={t('refund.termsHint', { count: state.terms.length, max: TERMS_MAX })}>
              <textarea
                id={`${uid}-terms`}
                value={state.terms}
                maxLength={TERMS_MAX}
                rows={3}
                onChange={(e) => onChange({ terms: e.target.value })}
                aria-invalid={Boolean(errors.terms)}
                aria-describedby={errors.terms ? `${uid}-terms-error` : undefined}
                className={cn(VENDOR_INPUT, 'resize-y')}
              />
            </Field>
          </section>

          {isEdit ? (
            <Check id={`${uid}-notify`} checked={state.notify} onChange={(v) => onChange({ notify: v })} describedBy={`${uid}-notify-hint`}>
              {t('notify.label')}
            </Check>
          ) : null}
          {isEdit ? (
            <p id={`${uid}-notify-hint`} className="-mt-3 text-xs text-text-secondary">
              {t('notify.hint')}
            </p>
          ) : null}

          {/* Product payment links */}
          <section aria-labelledby={`${uid}-links-title`} className="space-y-3">
            <h3 id={`${uid}-links-title`} className="text-base font-semibold text-text-primary">
              {t('links.title')}
            </h3>
            {isEdit && productId && productLinks !== undefined ? (
              <PaymentLinksEditor scope="PRODUCT" productId={productId} links={productLinks} onChanged={() => onLinksChanged?.()} />
            ) : (
              <p className="text-sm text-text-secondary">{t('links.saveFirst')}</p>
            )}
          </section>
        </div>
      )}
    </FormSection>
  );
}
