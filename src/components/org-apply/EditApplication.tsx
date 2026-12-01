'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { UPDATE_ORG_APPLICATION, type OrgApplicationStatusView } from '@/services/gql/orgApplications';
import { firstErrorField, serverErrorField, serverErrorKey, toUpdateFields, validateOrgForm, type FieldKey, type FormErrors, type OrgFormValues } from '@/lib/orgApplication';
import { orgMutate } from '@/lib/orgApplicationClient';
import { OrgFormFields, fieldId } from './OrgFormFields';
import { useOrgClient } from './useOrgClient';

function fromView(v: OrgApplicationStatusView): OrgFormValues {
  return {
    kind: v.kind,
    name: v.name,
    country: v.country,
    city: v.city ?? '',
    description: v.description,
    publicLink: v.publicLink ?? '',
    contactName: v.contactName,
    contactEmail: '',
    contactRole: v.contactRole,
    contactPhone: v.contactPhone ?? '',
    requestVerifiedBadge: v.requestVerifiedBadge,
    privacyAccepted: true,
  };
}

/** Edit + resubmit, only offered while the server says `canEdit` (changes requested). */
export default function EditApplication({ view, token, onSaved, onCancel }: { view: OrgApplicationStatusView; token: string | null; onSaved: (v: OrgApplicationStatusView) => void; onCancel: () => void }) {
  const t = useTranslations('orgApply');
  const client = useOrgClient();
  const [values, setValues] = useState<OrgFormValues>(() => fromView(view));
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverErrors, setServerErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const alertRef = useRef<HTMLDivElement>(null);

  const onChange = <K extends FieldKey>(key: K, value: OrgFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
    setServerErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFormError(null);
    setServerErrors({});
    const found = validateOrgForm(values, 'edit');
    setErrors(found);
    const first = firstErrorField(found);
    if (first) {
      requestAnimationFrame(() => document.getElementById(fieldId(first))?.focus());
      return;
    }
    setBusy(true);
    const res = await orgMutate(client, UPDATE_ORG_APPLICATION, { reference: view.reference, token: token ?? undefined, input: toUpdateFields(values) }, (d) => d.updateOrgApplication as OrgApplicationStatusView | null);
    setBusy(false);
    if (res.ok) return onSaved(res.data);
    const key = serverErrorKey(res.code);
    const field = serverErrorField(res.code);
    if (field === 'name') {
      setServerErrors({ name: key });
      requestAnimationFrame(() => document.getElementById(fieldId('name'))?.focus());
    } else {
      setFormError(key);
      requestAnimationFrame(() => alertRef.current?.focus());
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={busy} className="space-y-5 rounded-2xl border border-border-subtle bg-surface-default p-4">
      <h2 className="text-lg font-semibold text-text-primary">{t('edit.title')}</h2>
      <div ref={alertRef} tabIndex={-1} role="alert" aria-live="assertive" className="outline-none">
        {formError && <p className="rounded-lg bg-surface-danger p-3 text-sm text-text-primary">{t(`errors.${formError}`)}</p>}
      </div>
      <OrgFormFields mode="edit" values={values} errors={errors} serverErrors={serverErrors} disabled={busy} maskedEmail={view.contactEmailMasked} onChange={onChange} />
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} className="rounded-full bg-surface-brand px-6 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? t('edit.saving') : t('edit.submit')}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="rounded-full border border-border-subtle px-6 py-2.5 text-sm font-semibold text-text-primary hover:bg-surface-subtle disabled:opacity-60">
          {t('edit.cancel')}
        </button>
      </div>
    </form>
  );
}
