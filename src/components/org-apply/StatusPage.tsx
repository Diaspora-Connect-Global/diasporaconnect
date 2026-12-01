'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { MY_ORG_APPLICATIONS, ORG_APPLICATION_STATUS, type OrgApplicationStatusView } from '@/services/gql/orgApplications';
import { cleanReference, cleanToken } from '@/lib/orgApplication';
import { clearStatusToken, loadLastReference, loadStatusToken, orgQuery, saveStatusToken } from '@/lib/orgApplicationClient';
import { StatusBadge } from './StatusBadge';
import { StatusView } from './StatusView';
import { useAuthReady } from './useAuthReady';
import { useOrgClient } from './useOrgClient';

type Load =
  | { kind: 'loading' }
  | { kind: 'none' } // no reference to look up
  | { kind: 'unavailable' } // link no longer valid / not found
  | { kind: 'gone'; deleted: boolean }
  | { kind: 'view'; view: OrgApplicationStatusView };

/** `/apply/status`: the link from the emails (`?r=&t=`), plus "My applications" when signed in. */
export default function StatusPage() {
  const t = useTranslations('orgApply');
  const client = useOrgClient();
  const params = useSearchParams();
  const { ready, authed } = useAuthReady();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [mine, setMine] = useState<OrgApplicationStatusView[] | null>(null);
  const credentials = useRef<{ reference: string | null; token: string | null } | null>(null);

  // Resolve reference + token ONCE: URL first, then this tab's session. The token is kept in sessionStorage
  // only and removed from the address bar.
  const initialised = useRef(false);
  const resolve = useCallback(() => {
    const urlRef = cleanReference(params.get('r'));
    const urlToken = cleanToken(params.get('t'));
    const reference = urlRef ?? cleanReference(loadLastReference());
    if (reference && urlToken) {
      saveStatusToken(reference, urlToken);
      window.history.replaceState(null, '', `${window.location.pathname}?r=${encodeURIComponent(reference)}`);
    }
    credentials.current = { reference, token: urlToken ?? (reference ? loadStatusToken(reference) : null) };
  }, [params]);

  const fetchView = useCallback(async () => {
    const c = credentials.current;
    if (!c?.reference) return setLoad({ kind: 'none' });
    const res = await orgQuery(client, ORG_APPLICATION_STATUS, { reference: c.reference, token: c.token ?? undefined }, (d) => d.orgApplicationStatus as OrgApplicationStatusView | null);
    setLoad(res.ok ? { kind: 'view', view: res.data } : { kind: 'unavailable' });
  }, [client]);

  useEffect(() => {
    if (!ready || initialised.current) return;
    initialised.current = true;
    resolve();
    void fetchView();
  }, [ready, resolve, fetchView]);

  useEffect(() => {
    if (!authed) return;
    void orgQuery(client, MY_ORG_APPLICATIONS, undefined, (d) => d.myOrgApplications as OrgApplicationStatusView[] | null).then((r) => setMine(r.ok ? r.data : []));
  }, [authed, client]);

  const current = load.kind === 'view' ? load.view : null;
  const others = (mine ?? []).filter((a) => a.reference !== current?.reference);

  return (
    <div className="space-y-8">
      {load.kind === 'loading' && <p role="status" className="text-base text-text-secondary">{t('status.loading')}</p>}

      {load.kind === 'view' && (
        <StatusView
          view={load.view}
          token={credentials.current?.token ?? null}
          onView={(view) => setLoad({ kind: 'view', view })}
          onGone={(deleted) => {
            const ref = load.view.reference;
            if (deleted) {
              clearStatusToken(ref);
              setLoad({ kind: 'gone', deleted: true });
            } else void fetchView();
          }}
        />
      )}

      {load.kind === 'gone' && (
        <section className="space-y-3 rounded-2xl border border-border-subtle bg-surface-default p-5" role="status">
          <h1 className="text-xl font-bold text-text-primary">{t('gone.title')}</h1>
          <p className="text-base text-text-secondary">{t('gone.deleted')}</p>
          <Link href="/apply" className="inline-block rounded-full bg-surface-brand px-5 py-2.5 text-sm font-semibold text-white">{t('gone.applyAgain')}</Link>
        </section>
      )}

      {load.kind === 'unavailable' && (
        <section className="space-y-3 rounded-2xl border border-border-subtle bg-surface-default p-5" role="alert">
          <h1 className="text-xl font-bold text-text-primary">{t('unavailable.title')}</h1>
          <p className="text-base text-text-secondary">{t('unavailable.body')}</p>
          <Link href="/apply" className="inline-block rounded-full bg-surface-brand px-5 py-2.5 text-sm font-semibold text-white">{t('unavailable.cta')}</Link>
        </section>
      )}

      {load.kind === 'none' && !authed && (
        <section className="space-y-3 rounded-2xl border border-border-subtle bg-surface-default p-5">
          <h1 className="text-xl font-bold text-text-primary">{t('none.title')}</h1>
          <p className="text-base text-text-secondary">{t('none.body')}</p>
          <Link href="/apply" className="inline-block rounded-full bg-surface-brand px-5 py-2.5 text-sm font-semibold text-white">{t('none.cta')}</Link>
        </section>
      )}

      {authed && mine && (
        <section aria-labelledby="org-mine-title" className="space-y-3">
          <h2 id="org-mine-title" className="text-xl font-bold text-text-primary">{t('mine.title')}</h2>
          {(load.kind === 'none' ? mine : others).length === 0 ? (
            <p className="text-base text-text-secondary">{load.kind === 'none' ? t('mine.empty') : t('mine.noOthers')}</p>
          ) : (
            <ul className="space-y-3">
              {(load.kind === 'none' ? mine : others).map((a) => (
                <li key={a.reference} className="rounded-xl border border-border-subtle bg-surface-default p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 break-words text-base font-semibold text-text-primary">{a.name}</p>
                    <StatusBadge status={a.status} />
                  </div>
                  <p className="mt-1 text-sm text-text-secondary">{t('status.reference', { reference: a.reference })}</p>
                  <Link href={`/apply/status?r=${encodeURIComponent(a.reference)}`} className="mt-2 inline-block text-sm font-semibold text-text-brand underline">
                    {t('mine.view')}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link href="/apply" className="inline-block text-sm font-semibold text-text-brand underline">{t('mine.startAnother')}</Link>
        </section>
      )}
    </div>
  );
}
