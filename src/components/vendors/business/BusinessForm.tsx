'use client';

import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMutation } from '@apollo/client/react';
import { useLocale, useTranslations } from 'next-intl';
import { Globe, ImagePlus, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { COUNTRIES } from '@/data/CountryCodesWithFlags';
import { countryName } from '@/lib/countryName';
import { uploadFileToVendorSignedUrl } from '@/lib/vendor-upload';
import { REQUEST_VENDOR_UPLOAD_URL } from '@/services/gql/vendor';
import type { RequestVendorUploadUrlResponse } from '@/services/gql/types/vendor';
import { UPDATE_MY_VENDOR_PROFILE, type MyVendorBusiness } from '@/services/gql/vendorVerification';

import { serverMessage } from '../lib';
import { VENDOR_BTN_PRIMARY, VENDOR_BTN_SECONDARY, VENDOR_INPUT, VENDOR_LABEL } from '../shell/vendorUi';
import { LIMITS, toUpdateInput, validateBusiness, type BusinessErrors, type BusinessField, type BusinessFormValues } from './validation';

const LOGO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const LOGO_MAX = 5 * 1024 * 1024;

function initial(b: MyVendorBusiness): BusinessFormValues {
  return {
    displayName: b.displayName ?? '',
    description: b.description ?? '',
    logoUrl: b.logoUrl ?? '',
    businessEmail: b.businessEmail ?? '',
    businessPhone: b.businessPhone ?? '',
    website: b.website ?? '',
    line1: b.address?.line1 ?? '',
    line2: b.address?.line2 ?? '',
    city: b.address?.city ?? '',
    region: b.address?.region ?? '',
    postalCode: b.address?.postalCode ?? '',
    country: (b.address?.country ?? '').toUpperCase(),
  };
}

function Field({ id, label, hint, error, optional, children }: { id: string; label: string; hint?: string; error?: string; optional?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className={VENDOR_LABEL}>
        {label}
        {optional ? <span className="ml-1 font-normal text-text-secondary">({optional})</span> : null}
      </label>
      {children}
      {hint && !error ? <p id={`${id}-hint`} className="mt-1 text-xs text-text-secondary">{hint}</p> : null}
      {error ? <p id={`${id}-err`} role="alert" className="mt-1 text-sm text-text-danger">{error}</p> : null}
    </div>
  );
}

/** Every public business detail in one form. The key is the vendor, so the form starts from what is saved. */
export function BusinessForm({ business }: { business: MyVendorBusiness }) {
  const t = useTranslations('vendors.business');
  const locale = useLocale();
  const uid = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<BusinessFormValues>(() => initial(business));
  const [errors, setErrors] = useState<BusinessErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [save, { loading: saving }] = useMutation<{ updateMyVendorProfile: MyVendorBusiness }>(UPDATE_MY_VENDOR_PROFILE);
  const [requestUploadUrl] = useMutation<RequestVendorUploadUrlResponse>(REQUEST_VENDOR_UPLOAD_URL);

  const countries = useMemo(() => {
    const collator = new Intl.Collator(locale);
    return COUNTRIES.map((c) => ({ code: c.code, name: countryName(c.code, locale) })).sort((a, b) => collator.compare(a.name, b.name));
  }, [locale]);

  const id = (f: string) => `${uid}-${f}`;
  const err = (f: BusinessField) => (errors[f] ? t(`errors.${errors[f]}`, { min: LIMITS.nameMin, max: f === 'description' ? LIMITS.bio : f === 'displayName' ? LIMITS.nameMax : LIMITS.addressPart }) : undefined);
  const set = (f: BusinessField, value: string) => {
    setValues((p) => ({ ...p, [f]: value }));
    if (errors[f]) setErrors((p) => ({ ...p, [f]: undefined }));
  };
  const aria = (f: BusinessField, hint = false) => ({
    'aria-invalid': errors[f] ? true : undefined,
    'aria-describedby': errors[f] ? `${id(f)}-err` : hint ? `${id(f)}-hint` : undefined,
  });

  async function pickLogo(file: File) {
    setLogoError(null);
    if (!LOGO_TYPES.includes(file.type) || file.size > LOGO_MAX) {
      setLogoError(t('logoRules'));
      return;
    }
    setLogoBusy(true);
    try {
      const res = await requestUploadUrl({
        variables: { vendorId: business.id, fileName: file.name, contentType: file.type, fileType: 'logo' },
        context: { silentErrors: true },
      });
      const payload = res.data?.requestUploadUrl ?? res.data?.requestVendorUploadUrl;
      if (!payload) {
        setLogoError(serverMessage(res.error) ?? t('logoFailed'));
        return;
      }
      await uploadFileToVendorSignedUrl(payload.uploadUrl, file, file.type);
      set('logoUrl', payload.readUrl);
    } catch {
      setLogoError(t('logoFailed'));
    } finally {
      setLogoBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const found = validateBusiness(values);
    setErrors(found);
    const first = (Object.keys(found) as BusinessField[])[0];
    if (first) {
      document.getElementById(id(first))?.focus();
      return;
    }
    try {
      const res = await save({ variables: { input: toUpdateInput(values) }, context: { silentErrors: true } });
      if (!res.data?.updateMyVendorProfile) {
        setFormError(serverMessage(res.error) ?? t('saveFailed'));
        return;
      }
      toast.success(t('saved'));
    } catch {
      setFormError(t('saveFailed'));
    }
  }

  const inp = (f: BusinessField, hint = false) => ({
    id: id(f),
    value: values[f],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(f, e.target.value),
    ...aria(f, hint),
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5" aria-label={t('formLabel')}>
      <div className="space-y-4">
        <Field id={id('displayName')} label={t('fields.displayName')} error={err('displayName')}>
          <input type="text" autoComplete="organization" maxLength={200} className={VENDOR_INPUT} {...inp('displayName')} />
        </Field>

        <div>
          <span className={VENDOR_LABEL}>{t('fields.logo')}</span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-border-subtle bg-surface-subtle text-text-secondary">
              {values.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={values.logoUrl} alt={t('logoAlt')} className="size-full object-cover" />
              ) : (
                <ImagePlus className="size-6" aria-hidden />
              )}
            </span>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              data-testid="logo-file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void pickLogo(f);
              }}
            />
            <button type="button" disabled={logoBusy} onClick={() => fileRef.current?.click()} className={VENDOR_BTN_SECONDARY}>
              {logoBusy ? <Loader2 className="animate-spin" aria-hidden /> : <ImagePlus aria-hidden />}
              {values.logoUrl ? t('logoChange') : t('logoAdd')}
            </button>
            {values.logoUrl && !logoBusy && (
              <button type="button" onClick={() => set('logoUrl', '')} className={VENDOR_BTN_SECONDARY}>
                {t('logoRemove')}
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-text-secondary">{t('logoRules')}</p>
          <div role="status" aria-live="polite" className="text-sm text-text-secondary">{logoBusy ? t('logoUploading') : null}</div>
          {logoError && <p role="alert" className="mt-1 text-sm text-text-danger">{logoError}</p>}
        </div>

        <Field id={id('description')} label={t('fields.description')} hint={t('hints.description', { max: LIMITS.bio })} error={err('description')} optional={t('optional')}>
          <textarea rows={5} maxLength={LIMITS.bio + 200} className={`${VENDOR_INPUT} resize-y`} {...inp('description', true)} />
        </Field>
      </div>

      <fieldset className="space-y-4">
        <legend className="mb-1 text-base font-semibold text-text-primary">{t('contactTitle')}</legend>
        <Field id={id('businessEmail')} label={t('fields.email')} error={err('businessEmail')} optional={t('optional')}>
          <input type="email" inputMode="email" autoComplete="email" className={VENDOR_INPUT} {...inp('businessEmail')} />
        </Field>
        <Field id={id('businessPhone')} label={t('fields.phone')} hint={t('hints.phone')} error={err('businessPhone')} optional={t('optional')}>
          <input type="tel" inputMode="tel" autoComplete="tel" placeholder="+233241234567" className={VENDOR_INPUT} {...inp('businessPhone', true)} />
        </Field>
        <Field id={id('website')} label={t('fields.website')} hint={t('hints.website')} error={err('website')} optional={t('optional')}>
          <input type="url" inputMode="url" autoComplete="url" placeholder="https://" className={VENDOR_INPUT} {...inp('website', true)} />
        </Field>
      </fieldset>

      <fieldset className="space-y-4" id="address">
        <legend className="mb-1 text-base font-semibold text-text-primary">{t('addressTitle')}</legend>
        <p data-testid="address-recommended" className="-mt-2 text-sm text-text-secondary">{t('addressRecommended')}</p>
        <Field id={id('line1')} label={t('fields.line1')} error={err('line1')} optional={t('optional')}>
          <input type="text" autoComplete="address-line1" className={VENDOR_INPUT} {...inp('line1')} />
        </Field>
        <Field id={id('line2')} label={t('fields.line2')} error={err('line2')} optional={t('optional')}>
          <input type="text" autoComplete="address-line2" className={VENDOR_INPUT} {...inp('line2')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={id('city')} label={t('fields.city')} error={err('city')} optional={t('optional')}>
            <input type="text" autoComplete="address-level2" className={VENDOR_INPUT} {...inp('city')} />
          </Field>
          <Field id={id('region')} label={t('fields.region')} error={err('region')} optional={t('optional')}>
            <input type="text" autoComplete="address-level1" className={VENDOR_INPUT} {...inp('region')} />
          </Field>
          <Field id={id('postalCode')} label={t('fields.postalCode')} error={err('postalCode')} optional={t('optional')}>
            <input type="text" autoComplete="postal-code" className={VENDOR_INPUT} {...inp('postalCode')} />
          </Field>
          <Field id={id('country')} label={t('fields.country')} error={err('country')} optional={t('optional')}>
            <select autoComplete="country" className={VENDOR_INPUT} {...inp('country')}>
              <option value="">{t('countryPlaceholder')}</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>{c.name}</option>
              ))}
            </select>
          </Field>
        </div>
      </fieldset>

      {formError && <p role="alert" className="break-words rounded-lg bg-surface-danger p-3 text-sm text-text-danger">{formError}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={saving || logoBusy} className={VENDOR_BTN_PRIMARY}>
          {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Globe aria-hidden />}
          {saving ? t('saving') : t('save')}
        </button>
      </div>
    </form>
  );
}
