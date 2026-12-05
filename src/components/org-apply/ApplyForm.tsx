'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@apollo/client/react';
import { Link, useRouter } from '@/i18n/navigation';
import { GET_MY_PROFILE } from '@/services/gql/profile';
import { ORG_APPLICATION_FORM_TOKEN, SUBMIT_ORG_APPLICATION, type OrgApplicationSubmitResult } from '@/services/gql/orgApplications';
import { saveRedirectUrl } from '@/lib/authRedirect';
import {
  EMPTY_FORM,
  applyGate,
  PRIVACY_NOTICE_VERSION,
  firstErrorField,
  formTokenWait,
  serverErrorField,
  serverErrorKey,
  toSubmitFields,
  validateOrgForm,
  type FieldKey,
  type FormErrors,
  type OrgFormValues,
} from '@/lib/orgApplication';
import { orgMutate, orgQuery } from '@/lib/orgApplicationClient';
import { HoneypotField } from './HoneypotField';
import { OrgFormFields, fieldId } from './OrgFormFields';
import { ApplyIntro } from './ApplyIntro';
import { useAuthReady } from './useAuthReady';
import { useOrgClient } from './useOrgClient';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Application form. v2: an account is required; signed-out visitors see what applying involves and how to sign in. */
export default function ApplyForm() {
  const t = useTranslations('orgApply');
  const client = useOrgClient();
  const router = useRouter();
  const { ready, authed } = useAuthReady();

  const [values, setValues] = useState<OrgFormValues>(EMPTY_FORM);
  const [honeypot, setHoneypot] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverErrors, setServerErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'preparing' | 'sending'>('idle');
  // The gateway refuses the form token with NOT_ENABLED while applications are closed: say so instead of a form.
  const [notOpen, setNotOpen] = useState(false);
  const token = useRef<{ value: string; at: number } | null>(null);
  const touched = useRef<Set<FieldKey>>(new Set());
  const alertRef = useRef<HTMLDivElement>(null);
  const submitting = phase !== 'idle';

  const fetchToken = useCallback(async () => {
    const res = await orgQuery(client, ORG_APPLICATION_FORM_TOKEN, undefined, (d) => d.orgApplicationFormToken as string | null);
    token.current = res.ok ? { value: res.data, at: Date.now() } : null;
    return { tok: token.current, code: res.ok ? null : res.code };
  }, [client]);

  // The form token must be at least 4 s old when submitted: fetch it as soon as the form opens.
  useEffect(() => {
    if (!authed) return;
    void fetchToken().then(({ code }) => {
      if (code === 'NOT_ENABLED') setNotOpen(true);
    });
  }, [authed, fetchToken]);

  // Contact name is pre-filled from the profile (editable); the account email is shown read-only.
  const { data: profile } = useQuery<{ getProfile?: { profile?: { firstName?: string | null; lastName?: string | null; email?: string | null } | null } }>(
    GET_MY_PROFILE,
    { skip: !authed, context: { silentErrors: true } },
  );
  const accountEmail = (profile?.getProfile?.profile?.email ?? '').trim();
  useEffect(() => {
    const p = profile?.getProfile?.profile;
    if (!p) return;
    setValues((v) => ({
      ...v,
      contactName: touched.current.has('contactName') || v.contactName ? v.contactName : [p.firstName, p.lastName].filter(Boolean).join(' ').trim(),
    }));
  }, [profile]);

  const onChange = <K extends FieldKey>(key: K, value: OrgFormValues[K]) => {
    touched.current.add(key);
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
    setServerErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  };

  const focusField = (key: FieldKey) => {
    // After the error text has rendered.
    requestAnimationFrame(() => document.getElementById(fieldId(key))?.focus());
  };

  const showFormError = (key: string) => {
    setFormError(key);
    requestAnimationFrame(() => alertRef.current?.focus());
  };

  async function attempt(retried: boolean): Promise<void> {
    let tok = token.current;
    let wait = tok ? formTokenWait(tok.at, Date.now()) : -1;
    if (!tok || wait < 0) {
      const fresh = await fetchToken();
      if (!fresh.tok) return handleFailure(fresh.code);
      tok = fresh.tok;
      wait = formTokenWait(tok.at, Date.now());
    }
    if (wait > 0) {
      setPhase('preparing');
      await sleep(wait);
    }
    setPhase('sending');
    const res = await orgMutate(
      client,
      SUBMIT_ORG_APPLICATION,
      {
        input: {
          kind: values.kind,
          ...toSubmitFields(values),
          privacyNoticeAccepted: values.privacyAccepted,
          formToken: tok.value,
          website: honeypot,
        },
      },
      (d) => d.submitOrgApplication as OrgApplicationSubmitResult | null,
    );
    if (res.ok) {
      router.push(`/apply/status?r=${encodeURIComponent(res.data.reference)}`);
      return;
    }
    if (res.code === 'INVALID_FORM_TOKEN' && !retried) {
      token.current = null; // a fresh token is fetched, then waited for, then the submit is retried once
      return attempt(true);
    }
    handleFailure(res.code);
  }

  /** One place for every refusal, whether it came from fetching the form token or from submitting. */
  function handleFailure(code: string | null) {
    if (code === 'UNAUTHENTICATED') {
      saveRedirectUrl('/apply');
      router.push('/signin');
      return;
    }
    const key = serverErrorKey(code);
    const field = serverErrorField(code);
    if (field) {
      setServerErrors({ [field]: key });
      focusField(field);
    } else {
      showFormError(`errors.${key}`);
    }
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    setServerErrors({});
    const found = validateOrgForm(values, 'submit');
    setErrors(found);
    const first = firstErrorField(found);
    if (first) {
      focusField(first);
      return;
    }
    setPhase('preparing');
    try {
      await attempt(false);
    } finally {
      setPhase('idle');
    }
  };

  const gate = applyGate(ready, authed);
  if (gate === 'wait') return null;
  if (gate === 'signin') return <ApplyIntro />;
  if (notOpen) {
    return (
      <div className="space-y-4" data-testid="org-apply-not-open">
        <h1 className="text-2xl font-bold text-text-primary md:text-3xl">{t('form.title')}</h1>
        <p role="status" className="rounded-xl border border-border-subtle bg-surface-subtle p-4 text-base text-text-primary">{t('errors.notEnabled')}</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6" aria-busy={submitting}>
      <header className="space-y-2">
        <h1 className="text-2xl font-bold text-text-primary md:text-3xl">{t('form.title')}</h1>
        <p className="text-base text-text-secondary">{t('form.intro')}</p>
      </header>

      {Object.values(errors).some(Boolean) && (
        <p role="alert" className="rounded-lg bg-surface-danger p-3 text-sm text-text-primary">{t('form.fixErrors')}</p>
      )}
      <div ref={alertRef} tabIndex={-1} role="alert" aria-live="assertive" className="outline-none">
        {formError && (
          <p className="rounded-lg bg-surface-danger p-3 text-sm text-text-primary">
            {t(formError)}
            {formError === 'errors.accountEmailNotVerified' && (
              <>
                {' '}
                <Link href="/settings" className="font-semibold text-text-brand underline">{t('errors.verifyEmailLink')}</Link>
              </>
            )}
          </p>
        )}
      </div>

      <div className="relative">
        <OrgFormFields mode="submit" values={values} errors={errors} serverErrors={serverErrors} disabled={submitting} email={accountEmail} onChange={onChange} />
        <HoneypotField value={honeypot} onChange={setHoneypot} />
      </div>

      <section aria-labelledby="org-privacy-title" className="space-y-3 rounded-xl border border-border-subtle bg-surface-subtle p-4">
        <h2 id="org-privacy-title" className="text-sm font-semibold text-text-primary">{t('privacy.title')}</h2>
        {/* Collection notice, version {PRIVACY_NOTICE_VERSION} (the gateway records the same string). The wording still awaits legal sign-off. */}
        <p className="text-sm text-text-secondary">{t('privacy.body')}</p>
        <label className="flex cursor-pointer items-start gap-3">
          <input
            id={fieldId('privacyAccepted')}
            type="checkbox"
            checked={values.privacyAccepted}
            disabled={submitting}
            aria-invalid={!!errors.privacyAccepted}
            aria-describedby={errors.privacyAccepted ? 'org-privacy-error' : undefined}
            onChange={(e) => onChange('privacyAccepted', e.target.checked)}
            className="mt-1 size-4 shrink-0 accent-[#186682]"
            data-notice-version={PRIVACY_NOTICE_VERSION}
          />
          <span className="min-w-0 text-sm text-text-primary">
            {t.rich('privacy.accept', {
              link: (chunks) => (
                <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="font-medium text-text-brand underline">
                  {chunks}
                </Link>
              ),
            })}
            <span className="ml-1 text-text-danger" aria-hidden>*</span>
          </span>
        </label>
        <p id="org-privacy-error" aria-live="polite" className="text-sm text-text-danger">
          {errors.privacyAccepted ? t('validation.privacyRequired') : ''}
        </p>
      </section>

      <div className="space-y-2">
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-full bg-surface-brand px-6 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {phase === 'preparing' ? t('form.preparing') : phase === 'sending' ? t('form.sending') : t('form.submit')}
        </button>
        <p role="status" aria-live="polite" className="text-sm text-text-secondary">{phase === 'preparing' ? t('form.preparingHint') : ''}</p>
      </div>
    </form>
  );
}
