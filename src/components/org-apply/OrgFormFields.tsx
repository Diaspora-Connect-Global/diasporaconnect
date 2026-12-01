'use client';

import { useId, useMemo, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { COUNTRIES } from '@/data/CountryCodesWithFlags';
import { countryName } from '@/lib/countryName';
import { LIMITS, type FieldKey, type FormErrors, type OrgFormMode, type OrgFormValues } from '@/lib/orgApplication';

export const INPUT_CLASS =
  'w-full rounded-lg border bg-surface-default px-3 py-3 text-base text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-border-brand md:py-2.5 md:text-sm disabled:opacity-60';

interface Props {
  mode: OrgFormMode;
  values: OrgFormValues;
  errors: FormErrors;
  /** Server-side refusals tied to a field: i18n keys under `orgApply.errors`. */
  serverErrors?: Partial<Record<FieldKey, string>>;
  disabled?: boolean;
  /** Edit mode shows the masked email read-only. */
  maskedEmail?: string;
  /** Submit mode only: contact name / email were pre-filled from the signed-in account. */
  onChange: <K extends FieldKey>(key: K, value: OrgFormValues[K]) => void;
  children?: ReactNode;
}

export const fieldId = (key: FieldKey) => `org-field-${key}`;

function Field({
  name,
  label,
  required,
  hint,
  error,
  children,
}: {
  name: FieldKey;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: (a: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
}) {
  const id = fieldId(name);
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-text-primary">
        {label}
        {required && <span className="ml-1 text-text-danger" aria-hidden>*</span>}
      </label>
      {children({ id, describedBy, invalid: !!error })}
      {hint && <p id={hintId} className="text-sm text-text-secondary">{hint}</p>}
      <p id={errId} aria-live="polite" className="text-sm text-text-danger">{error}</p>
    </div>
  );
}

/** All applicant-editable fields. Kind, email and the privacy checkbox only appear when submitting. */
export function OrgFormFields({ mode, values, errors, serverErrors = {}, disabled, maskedEmail, onChange }: Props) {
  const t = useTranslations('orgApply');
  const locale = useLocale();
  const uid = useId();

  const countries = useMemo(() => {
    const collator = new Intl.Collator(locale);
    return COUNTRIES.map((c) => ({ code: c.code, name: countryName(c.code, locale) })).sort((a, b) => collator.compare(a.name, b.name));
  }, [locale]);

  const msg = (key: FieldKey): string | undefined => {
    const server = serverErrors[key];
    if (server) return t(`errors.${server}`);
    const e = errors[key];
    if (!e) return undefined;
    return t(`validation.${e.code}`, { min: e.min ?? 0, max: e.max ?? 0 });
  };
  const border = (invalid: boolean) => (invalid ? 'border-border-danger' : 'border-border-subtle');

  return (
    <div className="space-y-5">
      {mode === 'submit' && (
        <fieldset className="space-y-2" aria-describedby={msg('kind') ? `${uid}-kind-error` : undefined}>
          <legend className="text-sm font-medium text-text-primary">
            {t('fields.kind')}
            <span className="ml-1 text-text-danger" aria-hidden>*</span>
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['COMMUNITY', 'ASSOCIATION'] as const).map((k, i) => (
              <label
                key={k}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${values.kind === k ? 'border-border-brand bg-surface-brand-subtle' : 'border-border-subtle bg-surface-default'}`}
              >
                <input
                  type="radio"
                  name="org-kind"
                  id={i === 0 ? fieldId('kind') : undefined}
                  value={k}
                  checked={values.kind === k}
                  disabled={disabled}
                  onChange={() => onChange('kind', k)}
                  className="mt-1 size-4 shrink-0 accent-[#186682]"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-text-primary">{t(`kind.${k}.label`)}</span>
                  <span className="block text-sm text-text-secondary">{t(`kind.${k}.hint`)}</span>
                </span>
              </label>
            ))}
          </div>
          <p id={`${uid}-kind-error`} aria-live="polite" className="text-sm text-text-danger">{msg('kind')}</p>
        </fieldset>
      )}

      <Field name="name" label={t('fields.name')} required error={msg('name')} hint={t('hints.name', { min: LIMITS.nameMin, max: LIMITS.nameMax })}>
        {({ id, describedBy, invalid }) => (
          <input id={id} type="text" value={values.name} maxLength={LIMITS.nameMax + 20} disabled={disabled} autoComplete="organization"
            aria-invalid={invalid} aria-describedby={describedBy} className={`${INPUT_CLASS} ${border(invalid)}`}
            onChange={(e) => onChange('name', e.target.value)} />
        )}
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="country" label={t('fields.country')} required error={msg('country')}>
          {({ id, describedBy, invalid }) => (
            <select id={id} value={values.country} disabled={disabled} aria-invalid={invalid} aria-describedby={describedBy}
              className={`${INPUT_CLASS} ${border(invalid)}`} onChange={(e) => onChange('country', e.target.value)}>
              <option value="">{t('fields.countryPlaceholder')}</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>{c.name}</option>
              ))}
            </select>
          )}
        </Field>
        <Field name="city" label={t('fields.city')} error={msg('city')}>
          {({ id, describedBy, invalid }) => (
            <input id={id} type="text" value={values.city} maxLength={LIMITS.cityMax + 20} disabled={disabled} autoComplete="address-level2"
              aria-invalid={invalid} aria-describedby={describedBy} className={`${INPUT_CLASS} ${border(invalid)}`}
              onChange={(e) => onChange('city', e.target.value)} />
          )}
        </Field>
      </div>

      <Field name="description" label={t('fields.description')} required error={msg('description')} hint={t('hints.description', { min: LIMITS.descMin, max: LIMITS.descMax })}>
        {({ id, describedBy, invalid }) => (
          <>
            <textarea id={id} rows={5} value={values.description} maxLength={LIMITS.descMax + 100} disabled={disabled}
              aria-invalid={invalid} aria-describedby={`${describedBy ?? ''} ${id}-count`.trim()} className={`${INPUT_CLASS} ${border(invalid)} resize-y`}
              onChange={(e) => onChange('description', e.target.value)} />
            <p id={`${id}-count`} className={`text-right text-sm ${values.description.trim().length > LIMITS.descMax ? 'text-text-danger' : 'text-text-secondary'}`}>
              {t('counter', { count: values.description.trim().length, max: LIMITS.descMax })}
            </p>
          </>
        )}
      </Field>

      <Field name="publicLink" label={t('fields.publicLink')} error={msg('publicLink')} hint={t('hints.publicLink')}>
        {({ id, describedBy, invalid }) => (
          <input id={id} type="url" inputMode="url" value={values.publicLink} placeholder="https://" maxLength={LIMITS.linkMax + 50} disabled={disabled} autoComplete="off"
            aria-invalid={invalid} aria-describedby={describedBy} className={`${INPUT_CLASS} ${border(invalid)}`}
            onChange={(e) => onChange('publicLink', e.target.value)} />
        )}
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="contactName" label={t('fields.contactName')} required error={msg('contactName')}>
          {({ id, describedBy, invalid }) => (
            <input id={id} type="text" value={values.contactName} maxLength={LIMITS.contactNameMax + 20} disabled={disabled} autoComplete="name"
              aria-invalid={invalid} aria-describedby={describedBy} className={`${INPUT_CLASS} ${border(invalid)}`}
              onChange={(e) => onChange('contactName', e.target.value)} />
          )}
        </Field>
        <Field name="contactRole" label={t('fields.contactRole')} required error={msg('contactRole')} hint={t('hints.contactRole')}>
          {({ id, describedBy, invalid }) => (
            <input id={id} type="text" value={values.contactRole} maxLength={LIMITS.roleMax + 20} disabled={disabled} autoComplete="organization-title"
              aria-invalid={invalid} aria-describedby={describedBy} className={`${INPUT_CLASS} ${border(invalid)}`}
              onChange={(e) => onChange('contactRole', e.target.value)} />
          )}
        </Field>
      </div>

      {mode === 'submit' ? (
        <Field name="contactEmail" label={t('fields.contactEmail')} required error={msg('contactEmail')} hint={t('hints.contactEmail')}>
          {({ id, describedBy, invalid }) => (
            <input id={id} type="email" inputMode="email" value={values.contactEmail} maxLength={LIMITS.emailMax} disabled={disabled} autoComplete="email"
              aria-invalid={invalid} aria-describedby={describedBy} className={`${INPUT_CLASS} ${border(invalid)}`}
              onChange={(e) => onChange('contactEmail', e.target.value)} />
          )}
        </Field>
      ) : (
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-text-primary">{t('fields.contactEmail')}</p>
          <p className="break-all text-sm text-text-secondary">{maskedEmail}</p>
          <p className="text-sm text-text-secondary">{t('hints.emailLocked')}</p>
        </div>
      )}

      <Field name="contactPhone" label={t('fields.contactPhone')} error={msg('contactPhone')} hint={t('hints.contactPhone')}>
        {({ id, describedBy, invalid }) => (
          <input id={id} type="tel" inputMode="tel" value={values.contactPhone} maxLength={LIMITS.phoneMax + 10} disabled={disabled} autoComplete="tel"
            aria-invalid={invalid} aria-describedby={describedBy} className={`${INPUT_CLASS} ${border(invalid)}`}
            onChange={(e) => onChange('contactPhone', e.target.value)} />
        )}
      </Field>

      <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3">
        <label className="flex cursor-pointer items-start gap-3">
          <input id={fieldId('requestVerifiedBadge')} type="checkbox" checked={values.requestVerifiedBadge} disabled={disabled}
            aria-describedby={`${uid}-badge-hint`} onChange={(e) => onChange('requestVerifiedBadge', e.target.checked)}
            className="mt-1 size-4 shrink-0 accent-[#186682]" />
          <span className="min-w-0 text-sm font-medium text-text-primary">{t('fields.requestVerifiedBadge')}</span>
        </label>
        <p id={`${uid}-badge-hint`} className="mt-1 pl-7 text-sm text-text-secondary">{t('hints.requestVerifiedBadge')}</p>
      </div>
    </div>
  );
}
