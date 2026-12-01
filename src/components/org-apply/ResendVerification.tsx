'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { serverErrorKey } from '@/lib/orgApplication';
import { orgMutate } from '@/lib/orgApplicationClient';
import { RESEND_ORG_APPLICATION_VERIFICATION } from '@/services/gql/orgApplications';
import { INPUT_CLASS } from './OrgFormFields';
import { useOrgClient } from './useOrgClient';

const COOLDOWN_SECONDS = 30;

/**
 * "Send the confirmation email again". The server always answers true (it never says whether the
 * address matched), so the confirmation text is deliberately neutral. `knownEmail` skips the input when
 * the person just typed the address on the form.
 */
export function ResendVerification({ reference, knownEmail }: { reference: string; knownEmail?: string }) {
  const t = useTranslations('orgApply');
  const client = useOrgClient();
  const [email, setEmail] = useState(knownEmail ?? '');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; key: string } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const send = async () => {
    const address = email.trim();
    if (!address || busy || cooldown > 0) return;
    setBusy(true);
    setMessage(null);
    const res = await orgMutate(client, RESEND_ORG_APPLICATION_VERIFICATION, { reference, contactEmail: address }, (d) => d.resendOrgApplicationVerification as boolean | null);
    setBusy(false);
    if (res.ok && res.data === true) {
      setMessage({ kind: 'ok', key: 'resend.sent' });
      setCooldown(COOLDOWN_SECONDS);
      timer.current = setInterval(() => {
        setCooldown((c) => {
          if (c <= 1 && timer.current) clearInterval(timer.current);
          return Math.max(0, c - 1);
        });
      }, 1000);
    } else {
      setMessage({ kind: 'error', key: `errors.${serverErrorKey(res.ok ? null : res.code)}` });
    }
  };

  return (
    <div className="space-y-2">
      {!knownEmail && (
        <div className="space-y-1.5">
          <label htmlFor="org-resend-email" className="block text-sm font-medium text-text-primary">{t('resend.emailLabel')}</label>
          <input id="org-resend-email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`${INPUT_CLASS} border-border-subtle`} />
        </div>
      )}
      <button
        type="button"
        onClick={send}
        disabled={busy || cooldown > 0 || !email.trim()}
        className="rounded-full border border-text-brand px-4 py-2 text-sm font-semibold text-text-brand transition-colors hover:bg-surface-brand-subtle disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? t('resend.sending') : cooldown > 0 ? t('resend.wait', { seconds: cooldown }) : t('resend.button')}
      </button>
      <p role="status" aria-live="polite" className={`text-sm ${message?.kind === 'error' ? 'text-text-danger' : 'text-text-secondary'}`}>
        {message ? t(message.key) : ''}
      </p>
    </div>
  );
}
