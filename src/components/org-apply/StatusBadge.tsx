'use client';

import { AlertCircle, CheckCircle2, Clock, FileSearch, PenLine, XCircle, Ban } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { STATUS_STEPS } from '@/lib/orgApplication';
import type { OrgApplicationStatus } from '@/services/gql/orgApplications';

const STYLE: Record<OrgApplicationStatus, { icon: typeof Clock; tone: string }> = {
  SUBMITTED: { icon: Clock, tone: 'bg-surface-info' },
  UNDER_REVIEW: { icon: FileSearch, tone: 'bg-surface-info' },
  CHANGES_REQUESTED: { icon: PenLine, tone: 'bg-surface-warning' },
  APPROVED: { icon: CheckCircle2, tone: 'bg-surface-success' },
  REJECTED: { icon: XCircle, tone: 'bg-surface-danger' },
  WITHDRAWN: { icon: Ban, tone: 'bg-surface-subtle' },
  SPAM: { icon: AlertCircle, tone: 'bg-surface-subtle' },
};

/** Status as icon + text on a tinted background (colour is never the only signal). */
export function StatusBadge({ status }: { status: OrgApplicationStatus }) {
  const t = useTranslations('orgApply.status');
  // A status this build doesn't know (the gateway enum can grow) gets a neutral badge instead of a crash.
  const { icon: Icon, tone } = STYLE[status] ?? { icon: Clock, tone: 'bg-surface-subtle' };
  const label = t.has(`${status}.label`) ? t(`${status}.label`) : t('SUBMITTED.label');
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold text-text-primary ${tone}`}>
      <Icon className="size-4 shrink-0" aria-hidden />
      {label}
    </span>
  );
}

function stepIndex(status: OrgApplicationStatus): number {
  switch (status) {
    case 'SUBMITTED': return 0;
    case 'UNDER_REVIEW':
    case 'CHANGES_REQUESTED': return 1;
    case 'APPROVED':
    case 'REJECTED': return 2;
    default: return -1;
  }
}

/** Where the application stands, as an ordered list. Withdrawn / not-accepted ones have no timeline. */
export function StatusTimeline({ status }: { status: OrgApplicationStatus }) {
  const t = useTranslations('orgApply.timeline');
  const current = stepIndex(status);
  if (current < 0) return null;
  const labelFor = (step: OrgApplicationStatus, i: number) => {
    if (i === 1 && status === 'CHANGES_REQUESTED') return t('changes');
    if (i === 2 && status === 'REJECTED') return t('rejected');
    return t(step);
  };
  return (
    <ol className="space-y-2" aria-label={t('label')}>
      {STATUS_STEPS.map((step, i) => {
        const done = i < current || (i === current && (status === 'APPROVED' || status === 'REJECTED'));
        const active = i === current && !done;
        return (
          <li key={step} className="flex items-center gap-3 text-sm" aria-current={active ? 'step' : undefined}>
            <span
              aria-hidden
              className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done ? 'bg-surface-brand text-white' : active ? 'border-2 border-text-brand text-text-brand' : 'border border-border-subtle text-text-tertiary'}`}
            >
              {done ? <CheckCircle2 className="size-4" /> : i + 1}
            </span>
            <span className={`min-w-0 ${active ? 'font-semibold text-text-primary' : done ? 'text-text-primary' : 'text-text-tertiary'}`}>
              {labelFor(step, i)}
              <span className="sr-only">{done ? ` (${t('done')})` : active ? ` (${t('current')})` : ` (${t('pending')})`}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
