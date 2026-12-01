'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { VerifiedBadge } from '@/components/custom/VerifiedBadge';
import { WITHDRAW_ORG_APPLICATION, type OrgApplicationStatusView } from '@/services/gql/orgApplications';
import { isHttpsUrl, serverErrorKey, statusPanels } from '@/lib/orgApplication';
import { countryName } from '@/lib/countryName';
import { orgMutate } from '@/lib/orgApplicationClient';
import { StatusBadge, StatusTimeline } from './StatusBadge';
import { ResendVerification } from './ResendVerification';
import { useOrgClient } from './useOrgClient';

// Upload and edit code are only needed by the people who use them.
const DocumentsPanel = dynamic(() => import('./DocumentsPanel'), { ssr: false });
const EditApplication = dynamic(() => import('./EditApplication'), { ssr: false });

/** One application: where it stands, what the team said, and what the applicant can do next. */
export function StatusView({ view, token, onView, onGone }: { view: OrgApplicationStatusView; token: string | null; onView: (v: OrgApplicationStatusView) => void; onGone: (deleted: boolean) => void }) {
  const t = useTranslations('orgApply');
  const fmt = useFormatter();
  const locale = useLocale();
  const client = useOrgClient();
  const panels = statusPanels(view);
  const [editing, setEditing] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [deleteData, setDeleteData] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const withdraw = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await orgMutate(client, WITHDRAW_ORG_APPLICATION, { reference: view.reference, token: token ?? undefined, deleteData }, (d) => d.withdrawOrgApplication as boolean | null);
    setBusy(false);
    if (res.ok && res.data) onGone(deleteData);
    else setError(`errors.${serverErrorKey(res.ok ? null : res.code)}`);
  };

  const date = (iso?: string | null) => (iso ? fmt.dateTime(new Date(iso), { dateStyle: 'medium' }) : null);

  if (editing && panels.showEdit) {
    return <EditApplication view={view} token={token} onCancel={() => setEditing(false)} onSaved={(v) => { setEditing(false); onView(v); }} />;
  }

  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <p className="text-sm font-medium text-text-secondary">{t(`kind.${view.kind}.label`)}</p>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 break-words text-2xl font-bold text-text-primary md:text-3xl">{view.name}</h1>
          {view.verifiedBadgeGranted && <VerifiedBadge />}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <StatusBadge status={view.status} />
          <span className="text-sm text-text-secondary">{t('status.reference', { reference: view.reference })}</span>
        </div>
        <p className="text-base text-text-secondary">{t(`status.${view.status}.hint`)}</p>
      </header>

      {panels.showNote && (
        <section aria-labelledby="org-note-title" className="space-y-1 rounded-xl bg-surface-warning p-4">
          <h2 id="org-note-title" className="text-sm font-semibold text-text-primary">{t(view.status === 'REJECTED' ? 'note.rejectedTitle' : 'note.changesTitle')}</h2>
          <p className="whitespace-pre-line break-words text-base text-text-primary">{view.decisionNote}</p>
        </section>
      )}

      {panels.createdPath && (
        <Link href={panels.createdPath} className="inline-flex items-center gap-2 rounded-full bg-surface-brand px-5 py-3 text-base font-semibold text-white hover:opacity-90">
          {t(view.kind === 'COMMUNITY' ? 'approved.openCommunity' : 'approved.openAssociation')}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
      {view.status === 'APPROVED' && <p className="text-sm text-text-secondary">{t('approved.adminEmail')}</p>}

      {view.status === 'EMAIL_UNVERIFIED' && (
        <section className="space-y-2 rounded-xl border border-border-subtle p-4">
          <h2 className="text-sm font-semibold text-text-primary">{t('resend.title')}</h2>
          <ResendVerification reference={view.reference} />
        </section>
      )}

      {panels.terminal === false && <StatusTimeline status={view.status} />}

      <section aria-labelledby="org-summary-title" className="space-y-3 rounded-2xl border border-border-subtle bg-surface-default p-4">
        <h2 id="org-summary-title" className="text-lg font-semibold text-text-primary">{t('summary.title')}</h2>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <Row label={t('fields.country')} value={countryName(view.country, locale)} />
          {view.city && <Row label={t('fields.city')} value={view.city} />}
          <Row label={t('fields.contactName')} value={`${view.contactName} (${view.contactRole})`} />
          <Row label={t('fields.contactEmail')} value={view.contactEmailMasked} />
          {view.contactPhone && <Row label={t('fields.contactPhone')} value={view.contactPhone} />}
          {date(view.submittedAt) && <Row label={t('summary.submitted')} value={date(view.submittedAt)!} />}
          {date(view.decidedAt) && <Row label={t('summary.decided')} value={date(view.decidedAt)!} />}
          <Row label={t('summary.badge')} value={view.verifiedBadgeGranted ? t('summary.badgeGranted') : view.requestVerifiedBadge ? t('summary.badgeRequested') : t('summary.badgeNo')} />
        </dl>
        <div>
          <p className="text-sm font-medium text-text-secondary">{t('fields.description')}</p>
          <p className="whitespace-pre-line break-words text-sm text-text-primary">{view.description}</p>
        </div>
        {view.publicLink && isHttpsUrl(view.publicLink) && (
          <a href={view.publicLink} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex max-w-full items-center gap-1 break-all text-sm font-medium text-text-brand underline">
            {view.publicLink}
            <ExternalLink className="size-4 shrink-0" aria-hidden />
            <span className="sr-only">{t('summary.opensNewTab')}</span>
          </a>
        )}
      </section>

      {panels.showEdit && (
        <button type="button" onClick={() => setEditing(true)} className="rounded-full bg-surface-brand px-6 py-3 text-base font-semibold text-white hover:opacity-90">
          {t('edit.open')}
        </button>
      )}

      {panels.showDocuments && <DocumentsPanel view={view} token={token} onView={onView} />}
      {view.requestVerifiedBadge && !panels.showDocuments && view.status === 'EMAIL_UNVERIFIED' && (
        <p className="text-sm text-text-secondary">{t('documents.afterConfirm')}</p>
      )}

      {panels.showWithdraw && (
        <section aria-labelledby="org-withdraw-title" className="space-y-3 rounded-2xl border border-border-subtle p-4">
          <h2 id="org-withdraw-title" className="text-lg font-semibold text-text-primary">{t('withdraw.title')}</h2>
          {!withdrawOpen ? (
            <>
              <p className="text-sm text-text-secondary">{t('withdraw.intro')}</p>
              <button type="button" onClick={() => setWithdrawOpen(true)} className="rounded-full border border-border-danger px-5 py-2.5 text-sm font-semibold text-text-danger hover:bg-surface-danger">
                {t('withdraw.open')}
              </button>
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-text-primary">{t('withdraw.confirm')}</p>
              <label className="flex cursor-pointer items-start gap-3">
                <input type="checkbox" checked={deleteData} disabled={busy} onChange={(e) => setDeleteData(e.target.checked)} className="mt-1 size-4 shrink-0 accent-[#186682]" />
                <span className="text-sm text-text-primary">{t('withdraw.deleteData')}</span>
              </label>
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={withdraw} disabled={busy} className="rounded-full bg-text-danger px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60">
                  {busy ? t('withdraw.working') : t('withdraw.submit')}
                </button>
                <button type="button" onClick={() => setWithdrawOpen(false)} disabled={busy} className="rounded-full border border-border-subtle px-5 py-2.5 text-sm font-semibold text-text-primary hover:bg-surface-subtle">
                  {t('withdraw.keep')}
                </button>
              </div>
            </div>
          )}
          <p role="alert" aria-live="assertive" className="text-sm text-text-danger">{error ? t(error) : ''}</p>
        </section>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="font-medium text-text-secondary">{label}</dt>
      <dd className="break-words text-text-primary">{value}</dd>
    </div>
  );
}
