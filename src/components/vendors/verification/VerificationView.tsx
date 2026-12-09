'use client';

import { useQuery } from '@apollo/client/react';
import { useTranslations } from 'next-intl';
import { AlertTriangle, CheckCircle2, Clock, ShieldCheck, type LucideIcon } from 'lucide-react';

import PageLoader from '@/components/custom/PageLoader';
import { ErrorState } from '@/components/feedback';
import { GET_MY_VENDOR_VERIFICATION, type VendorVerification, type VendorVerificationStatus } from '@/services/gql/vendorVerification';
import { cn } from '@/lib/utils';

import { VENDOR_CARD, VENDOR_CARD_PAD } from '../shell/vendorUi';
import { VendorScreenHeading } from '../shell/VendorScreenHeading';
import { DocumentRow } from './DocumentRow';
import { OVERALL_KEY } from './documents';

const BANNER: Record<VendorVerificationStatus, { icon: LucideIcon; tone: string }> = {
  NOT_STARTED: { icon: ShieldCheck, tone: 'bg-surface-info text-text-info' },
  IN_PROGRESS: { icon: ShieldCheck, tone: 'bg-surface-info text-text-info' },
  IN_REVIEW: { icon: Clock, tone: 'bg-surface-info text-text-info' },
  ACTION_NEEDED: { icon: AlertTriangle, tone: 'bg-surface-danger text-text-danger' },
  VERIFIED: { icon: CheckCircle2, tone: 'bg-surface-success text-text-success' },
};

export function VerificationView({ welcome = false }: { welcome?: boolean }) {
  const t = useTranslations('vendors.verification');
  const { data, loading, error, refetch } = useQuery<{ myVendorVerification: VendorVerification }>(GET_MY_VENDOR_VERIFICATION, {
    context: { silentErrors: true },
    fetchPolicy: 'cache-and-network',
  });
  const v = data?.myVendorVerification;

  if (!v && loading) return <PageLoader />;
  if (!v) {
    return (
      <div className={VENDOR_CARD}>
        <ErrorState
          title={t('loadFailedTitle')}
          description={t('loadFailedBody')}
          retryLabel={t('retry')}
          onRetry={async () => {
            await refetch();
          }}
          retrying={loading && !!error}
        />
      </div>
    );
  }

  const { icon: Icon, tone } = BANNER[v.status];
  const key = OVERALL_KEY[v.status];

  return (
    <div className="space-y-5">
      <VendorScreenHeading title={t('title')} subtitle={t('subtitle')} />

      {welcome && v.status === 'NOT_STARTED' && (
        <p data-testid="verification-welcome" className="rounded-xl bg-surface-brand-subtle p-3 text-sm text-text-brand sm:text-base">{t('welcome')}</p>
      )}

      <section aria-labelledby="verification-status-title" data-testid="verification-banner" className={cn('flex items-start gap-3 rounded-2xl p-4', tone)}>
        <Icon className="mt-0.5 size-6 shrink-0" aria-hidden />
        <div className="min-w-0">
          <h2 id="verification-status-title" className="text-base font-semibold sm:text-lg">{t(`banner.${key}.title`)}</h2>
          <p className="mt-0.5 text-sm">{t(`banner.${key}.body`)}</p>
        </div>
      </section>

      <section aria-labelledby="verification-docs-title" className={cn(VENDOR_CARD, VENDOR_CARD_PAD)}>
        <h2 id="verification-docs-title" className="text-lg font-semibold text-text-primary sm:text-xl">{t('documentsTitle')}</h2>
        <p className="mt-1 text-sm text-text-secondary">{t('fileRules')}</p>
        <ul className="mt-4 space-y-3">
          {v.documents.map((doc) => (
            <DocumentRow key={doc.type} doc={doc} onChanged={() => refetch()} />
          ))}
        </ul>
        <p className="mt-4 text-xs text-text-secondary">{t('privacy')}</p>
      </section>
    </div>
  );
}
