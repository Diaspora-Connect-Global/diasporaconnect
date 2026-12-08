'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLazyQuery } from '@apollo/client/react';
import { Loader2, Lock, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { EmptyState, ErrorState } from '@/components/feedback';
import { useImageFallback } from '@/components/ui/ImageWithFallback';
import { Link } from '@/i18n/navigation';
import { toCdnUrl } from '@/lib/cdn';
import { profileUrl } from '@/lib/profileUrl';
import { useOwnerEnum } from '@/components/community/embassy/communityVariant';
import {
  ASSOCIATION_MEMBERS_TAB,
  COMMUNITY_MEMBERS_TAB,
  type MemberCardRow,
  type MembersPage,
} from './memberQueries';

/** One page of the list. The gateway caps a page at 200. */
const PAGE_SIZE = 24;

/** Roles that get a badge. Plain members get none. */
const STAFF_ROLES = new Set(['ADMIN', 'MODERATOR', 'OWNER']);

function MemberAvatar({ src }: { src?: string | null }) {
  const { src: resolved, onError } = useImageFallback(src ? toCdnUrl(src) : undefined, '/PROFILE.png');
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={resolved || '/PROFILE.png'}
      alt=""
      width={48}
      height={48}
      loading="lazy"
      onError={onError}
      className="size-12 shrink-0 rounded-full border border-border-subtle object-cover"
    />
  );
}

interface EmbassyMembersTabProps {
  communityId: string;
  /** The viewer is an ACTIVE member. Only then is the list requested at all. */
  isMember: boolean;
}

/**
 * The "Members" tab of a community / association page: the other people who
 * belong, as a paged list of cards. Visible content only: avatar, name,
 * headline and a badge for staff. No email, phone or ids are shown. The
 * list query is skipped for non-members (who see a "join" line instead); the
 * gateway's content gate is what actually enforces access.
 */
export function EmbassyMembersTab({ communityId, isMember }: EmbassyMembersTabProps) {
  const t = useTranslations('community.memberList');
  const isAssociation = useOwnerEnum() === 'ASSOCIATION';

  const [rows, setRows] = useState<MemberCardRow[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [started, setStarted] = useState(false);

  const [loadCommunity, { loading: commLoading }] = useLazyQuery<{ listCommunityMembers: MembersPage }>(
    COMMUNITY_MEMBERS_TAB,
    { fetchPolicy: 'network-only' },
  );
  const [loadAssociation, { loading: assocLoading }] = useLazyQuery<{ getAssociationMembers: MembersPage }>(
    ASSOCIATION_MEMBERS_TAB,
    { fetchPolicy: 'network-only' },
  );
  const loading = isAssociation ? assocLoading : commLoading;

  // Guards against a stale page landing after the viewer switched community.
  const generation = useRef(0);

  const fetchPage = useCallback(
    async (offset: number) => {
      const gen = generation.current;
      setFailed(false);
      try {
        let page: MembersPage | undefined;
        if (isAssociation) {
          const res = await loadAssociation({
            variables: { associationId: communityId, page: Math.floor(offset / PAGE_SIZE) + 1, limit: PAGE_SIZE },
          });
          if (res.error) throw res.error;
          page = res.data?.getAssociationMembers;
        } else {
          const res = await loadCommunity({ variables: { communityId, limit: PAGE_SIZE, offset } });
          if (res.error) throw res.error;
          page = res.data?.listCommunityMembers;
        }
        if (gen !== generation.current) return;
        if (!page) throw new Error('empty');
        const next = page.members ?? [];
        setTotal(page.total ?? 0);
        setRows((prev) => {
          const base = offset === 0 ? [] : prev;
          const seen = new Set(base.map((m) => m.userId));
          return [...base, ...next.filter((m) => !seen.has(m.userId))];
        });
        setHasMore(page.hasMore ?? offset + next.length < (page.total ?? 0));
      } catch {
        if (gen === generation.current) setFailed(true);
      } finally {
        if (gen === generation.current) setStarted(true);
      }
    },
    [communityId, isAssociation, loadAssociation, loadCommunity],
  );

  useEffect(() => {
    generation.current += 1;
    setRows([]);
    setTotal(0);
    setHasMore(false);
    setStarted(false);
    if (isMember) void fetchPage(0);
  }, [isMember, fetchPage]);

  if (!isMember) {
    return (
      <div className="mx-auto max-w-3xl px-3 py-6 lg:px-6">
        <EmptyState size="sm" icon={Lock} title={t('joinTitle')} description={t('joinBody')} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-3 py-6 lg:px-6">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="heading-xsmall text-text-primary">{t('title')}</h2>
        {started && !failed && <span className="caption-medium text-text-secondary">{t('count', { count: total })}</span>}
      </div>

      {!started ? (
        <div className="flex items-center justify-center py-10 text-text-secondary" role="status">
          <Loader2 className="size-5 animate-spin" aria-hidden />
          <span className="sr-only">{t('loading')}</span>
        </div>
      ) : failed && rows.length === 0 ? (
        <ErrorState
          size="sm"
          title={t('errorTitle')}
          description={t('errorBody')}
          retryLabel={t('retry')}
          onRetry={() => fetchPage(0)}
          retrying={loading}
        />
      ) : rows.length === 0 ? (
        <EmptyState size="sm" icon={Users} title={t('empty')} />
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {rows.map((m) => {
              const isStaff = STAFF_ROLES.has((m.role ?? '').toUpperCase());
              const name = m.displayName?.trim() || t('fallbackName');
              return (
                <li key={m.userId} className="min-w-0">
                  <Link
                    href={profileUrl({ userId: m.userId })}
                    prefetch={false}
                    className="flex min-w-0 items-center gap-3 rounded-xl border border-border-subtle bg-surface-default p-3 transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
                  >
                    <MemberAvatar src={m.avatarUrl} />
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-semibold text-text-primary">{name}</span>
                        {isStaff && (
                          <span className="shrink-0 rounded-full bg-surface-brand-light px-2 py-0.5 text-xs font-medium text-text-brand">
                            {(m.role ?? '').toUpperCase() === 'MODERATOR' ? t('roleModerator') : t('roleAdmin')}
                          </span>
                        )}
                      </span>
                      {m.headline?.trim() && (
                        <span className="block truncate text-xs text-text-secondary">{m.headline.trim()}</span>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>

          {failed && <p className="caption-medium mt-3 text-center text-text-danger">{t('errorBody')}</p>}

          {hasMore && (
            <button
              type="button"
              onClick={() => void fetchPage(rows.length)}
              disabled={loading}
              className="label-medium mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border-brand py-2 text-text-brand disabled:opacity-50"
            >
              {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {t('loadMore')}
            </button>
          )}
        </>
      )}
    </div>
  );
}

export default EmbassyMembersTab;
