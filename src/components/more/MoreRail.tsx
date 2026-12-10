'use client';

import { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, BadgeCheck, ChevronRight, FileText, Headset, Info, LogOut, Settings, ShieldCheck, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@apollo/client/react';
import { Link } from '@/i18n/navigation';
import LocaleSwitcher from '@/components/LocalSwitcher';
import { LogoutConfirmModal } from '@/components/auth/LogoutConfirmModal';
import { useImageFallback } from '@/components/ui/ImageWithFallback';
import { UserBadge } from '@/components/custom/userBadge';
import { GET_MY_PROFILE, type GetProfileResponse } from '@/services/gql/profile';
import { GET_MY_KYC_STATUS } from '@/services/gql/kyc';
import type { GetMyKycStatusResponse } from '@/services/gql/types/kyc';
import { isVerifiedKycStatus } from '@/hooks/useKYCVerification';
import { useLocalSignOut } from '@/hooks/useLocalSignOut';
import { displayName } from '@/lib/displayName';
import { mapTrustScoreToTier } from '@/lib/userTier';
import { toCdnUrl } from '@/lib/cdn';
import { ICON_CHIP_CLASS } from './MoreLinkCard';
import { MORE_ACCOUNT_LINKS, MORE_RAIL_LINKS } from './moreLinks';

const ROW_CLASS =
  'group flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left text-sm text-text-primary transition-colors hover:text-text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand';

const HELP_ICONS: Record<Exclude<(typeof MORE_RAIL_LINKS)[number]['key'], 'contact'>, LucideIcon> = {
  privacy: ShieldCheck,
  terms: FileText,
  about: Info,
};

/** Year the account was created, or null when the server sent nothing usable. */
function memberSinceYear(createdAt: string | null | undefined): number | null {
  if (!createdAt) return null;
  const year = new Date(createdAt).getFullYear();
  return Number.isFinite(year) && year > 2000 ? year : null;
}

function RailRow({ href, icon: Icon, label, detail, testId }: { href: string; icon: LucideIcon; label: string; detail?: string; testId: string }) {
  return (
    <Link href={href} prefetch={false} className={ROW_CLASS} data-testid={testId}>
      <span className={`grid size-9 shrink-0 place-items-center rounded-full ${ICON_CHIP_CLASS}`}>
        <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {detail && <span className="block text-sm leading-snug text-muted-foreground">{detail}</span>}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-text-brand" aria-hidden />
    </Link>
  );
}

/**
 * Right rail of the More page (phones: below the content). Who you are, with the
 * same trust badge the profile page shows, your network, verification (only while
 * you are not verified), settings and sign out; then help and legal. Every value is real.
 */
export function MoreRail() {
  const t = useTranslations('more.rail');
  const tLegal = useTranslations('legal');
  const tHeader = useTranslations('home.header');
  const signOut = useLocalSignOut();
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  // Already in the cache: the shell's boot gate loaded it before this page mounted.
  const { data: profileData } = useQuery<GetProfileResponse>(GET_MY_PROFILE, { fetchPolicy: 'cache-first' });
  // Only decides whether the "Get verified" offer shows: a failure means "no offer", never a toast.
  const { data: kycData, loading: kycLoading } = useQuery<GetMyKycStatusResponse>(GET_MY_KYC_STATUS, {
    fetchPolicy: 'cache-first',
    context: { silentErrors: true },
  });
  const profile = profileData?.getProfile?.profile ?? null;

  const name = displayName(profile, t('memberFallback'));
  // The badge beside the name is the profile page's: the trust tier from the trust score
  // (none below the first tier), coloured by tier. Same function, so the two never disagree.
  const tier = mapTrustScoreToTier(profile?.trustScore);
  // Identity verification (KYC) is a separate thing: it only decides the "Get verified" offer.
  const kycVerified = isVerifiedKycStatus(kycData?.getMyKYCStatus?.status) || profile?.verificationStatus === 'verified';
  const since = memberSinceYear(profile?.createdAt);
  const connections = Math.max(0, profile?.connectionCount ?? 0);
  const { src: avatarSrc, onError: onAvatarError } = useImageFallback(
    profile?.avatarUrl ? toCdnUrl(profile.avatarUrl) : undefined,
    '/PROFILE.png',
  );

  return (
    <aside aria-label={t('label')} className="min-w-0 space-y-5" data-testid="more-rail">
      <section className="rounded-2xl border border-border-subtle bg-surface-default p-4">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={avatarSrc || '/PROFILE.png'}
            alt=""
            onError={onAvatarError}
            className="size-16 shrink-0 rounded-full object-cover ring-2 ring-surface-info"
          />
          <div className="min-w-0 flex-1">
            {/* Long names wrap (even a single very long word) and are never cut off, so the badge
                always shows. A word joiner keeps it after the last word; only a last word too long
                to share a line with it pushes the badge, whole, onto the next line. */}
            <p className="text-base font-semibold leading-snug text-text-primary [overflow-wrap:anywhere]" data-testid="more-rail-name">
              {name}
              {tier && (
                <>
                  {'⁠'}
                  <span className="ml-1 inline-block align-[-4px]" aria-hidden data-testid="more-rail-verified" data-tier={tier}>
                    <UserBadge tier={tier} size="md" className="block size-5" />
                  </span>
                  <span className="sr-only"> {t('trustBadge', { tier })}</span>
                </>
              )}
            </p>
            {since !== null && <p className="mt-1 text-xs text-muted-foreground">{t('memberSince', { year: since })}</p>}
          </div>
        </div>

        <Link
          href={MORE_ACCOUNT_LINKS.profile}
          prefetch={false}
          className="mt-4 flex items-center justify-between rounded-xl bg-surface-info px-4 py-2.5 text-sm font-medium text-text-brand transition-colors hover:bg-surface-brand-light/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
        >
          {t('viewProfile')}
          <ChevronRight className="size-4" aria-hidden />
        </Link>

        <ul className="mt-2 divide-y divide-border-subtle">
          <li>
            <RailRow
              href={MORE_ACCOUNT_LINKS.network}
              icon={UsersRound}
              label={t('network')}
              detail={connections > 0 ? t('connections', { count: connections }) : t('findPeople')}
              testId="more-rail-network"
            />
          </li>
          {/* Verification is optional and only offered while the viewer is not verified
              (and only once we know: no offer while the status is still loading). */}
          {!kycVerified && !kycLoading && (
            <li>
              <RailRow href={MORE_ACCOUNT_LINKS.verify} icon={BadgeCheck} label={t('verify')} detail={t('verifyHint')} testId="more-rail-verify" />
            </li>
          )}
          <li>
            <RailRow href={MORE_ACCOUNT_LINKS.settings} icon={Settings} label={t('settings')} testId="more-rail-settings" />
          </li>
          <li>
            <button type="button" onClick={() => setConfirmSignOut(true)} className={ROW_CLASS} data-testid="more-rail-sign-out">
              <span className={`grid size-9 shrink-0 place-items-center rounded-full ${ICON_CHIP_CLASS}`}>
                <LogOut className="size-[18px]" strokeWidth={1.75} aria-hidden />
              </span>
              <span className="min-w-0 flex-1 font-medium">{t('signOut')}</span>
            </button>
          </li>
        </ul>
      </section>

      <section aria-labelledby="more-help-heading" className="rounded-2xl border border-border-subtle bg-surface-default p-4">
        <div className="flex items-start gap-3">
          <span className={`grid size-11 shrink-0 place-items-center rounded-full ${ICON_CHIP_CLASS}`}>
            <Headset className="size-5" strokeWidth={1.75} aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 id="more-help-heading" className="text-sm font-semibold text-text-primary">
              {t('helpTitle')}
            </h2>
            <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{t('helpBody')}</p>
          </div>
        </div>
        <Link
          href="/contact"
          prefetch={false}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-surface-info px-4 py-2 text-sm font-medium text-text-brand transition-colors hover:bg-surface-brand-light/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
        >
          {tLegal('contact')}
          <ArrowRight className="size-4" aria-hidden />
        </Link>

        <ul className="mt-3 divide-y divide-border-subtle">
          {MORE_RAIL_LINKS.filter((l): l is (typeof MORE_RAIL_LINKS)[number] & { key: keyof typeof HELP_ICONS } => l.key !== 'contact').map((link) => {
            const Icon = HELP_ICONS[link.key];
            return (
              <li key={link.key}>
                <Link href={link.href} prefetch={false} className={ROW_CLASS}>
                  <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
                  <span className="flex-1">{t(`links.${link.key}`)}</span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs text-muted-foreground">
          <LocaleSwitcher selectClassName="h-auto px-0 py-0 text-xs font-medium text-text-primary" />
          <span>{tHeader('copyright', { year: new Date().getFullYear() })}</span>
        </div>
      </section>

      <LogoutConfirmModal open={confirmSignOut} onCancel={() => setConfirmSignOut(false)} onConfirm={signOut} />
    </aside>
  );
}
