'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { CONFIRM_ORG_APPLICATION_EMAIL, type OrgApplicationStatusView } from '@/services/gql/orgApplications';
import { cleanReference, cleanToken, serverErrorKey } from '@/lib/orgApplication';
import { orgMutate, saveStatusToken } from '@/lib/orgApplicationClient';
import { ResendVerification } from './ResendVerification';
import { StatusView } from './StatusView';
import { useOrgClient } from './useOrgClient';

type State =
  | { kind: 'working' }
  | { kind: 'done'; view: OrgApplicationStatusView }
  | { kind: 'error'; key: string };

/** `/apply/verify?t=<verify>&s=<status>&r=<reference>`: confirm the email once, then show the application. */
export default function VerifyPage() {
  const t = useTranslations('orgApply');
  const client = useOrgClient();
  const params = useSearchParams();
  const [state, setState] = useState<State>({ kind: 'working' });
  const started = useRef(false);
  const reference = cleanReference(params.get('r'));
  const statusToken = cleanToken(params.get('s'));
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    // The verify token is single use: never confirm twice (React strict mode runs effects twice in dev).
    if (started.current) return;
    started.current = true;
    const verifyToken = cleanToken(params.get('t'));
    // Take the tokens out of the address bar right away; the status token stays in memory + sessionStorage.
    window.history.replaceState(null, '', `${window.location.pathname}${reference ? `?r=${encodeURIComponent(reference)}` : ''}`);
    if (!verifyToken) {
      setState({ kind: 'error', key: 'tokenInvalid' });
      return;
    }
    void orgMutate(client, CONFIRM_ORG_APPLICATION_EMAIL, { token: verifyToken }, (d) => d.confirmOrgApplicationEmail as OrgApplicationStatusView | null).then((res) => {
      if (res.ok) {
        const ref = cleanReference(res.data.reference) ?? reference;
        if (ref && statusToken) saveStatusToken(ref, statusToken);
        setToken(statusToken);
        setState({ kind: 'done', view: res.data });
      } else setState({ kind: 'error', key: serverErrorKey(res.code) });
    });
  }, [client, params, reference, statusToken]);

  if (state.kind === 'working') return <p role="status" className="text-base text-text-secondary">{t('verify.working')}</p>;

  if (state.kind === 'error') {
    const expired = state.key === 'tokenExpired';
    return (
      <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface-default p-5" role="alert">
        <h1 className="text-xl font-bold text-text-primary">{t(expired ? 'verify.expiredTitle' : 'verify.failedTitle')}</h1>
        <p className="text-base text-text-secondary">{t(`errors.${state.key}`)}</p>
        {reference && (expired || state.key === 'tokenInvalid') && (
          <>
            <p className="text-sm text-text-secondary">{t('verify.alreadyConfirmed')}</p>
            <Link href={`/apply/status?r=${encodeURIComponent(reference)}`} className="inline-block text-sm font-semibold text-text-brand underline">{t('verify.viewStatus')}</Link>
            <ResendVerification reference={reference} />
          </>
        )}
        {!reference && <Link href="/apply" className="inline-block rounded-full bg-surface-brand px-5 py-2.5 text-sm font-semibold text-white">{t('unavailable.cta')}</Link>}
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <p role="status" className="rounded-xl bg-surface-success p-3 text-sm font-medium text-text-primary">{t('verify.confirmed')}</p>
      {state.view.requestVerifiedBadge && state.view.canUploadDocuments && <p className="text-base text-text-secondary">{t('verify.uploadPrompt')}</p>}
      <StatusView
        view={state.view}
        token={token}
        onView={(view) => setState({ kind: 'done', view })}
        onGone={() => setState({ kind: 'error', key: 'notFound' })}
      />
    </div>
  );
}
