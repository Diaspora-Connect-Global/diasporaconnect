'use client';

import { useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { useTranslations } from 'next-intl';
import { Lock, Users } from 'lucide-react';
import { EmptyState, ErrorState } from '@/components/feedback';
import { Spinner } from '@/components/ui/spinner';
import { FriendActionButtons, type FriendButtonType } from '@/components/friends/FriendActionButtons';
import { FriendPersonRow } from '@/components/friends/FriendPersonRow';
import { displayName } from '@/lib/displayName';
import {
  PROFILE_FRIENDS,
  type ProfileFriend,
  type ProfileFriendViewerStatus,
  type ProfileFriendsData,
  type ProfileFriendsVars,
} from '@/services/gql/profileFriends';

const PAGE = 20;
/** We draw our own error state, so the global error toast stays quiet. */
const SILENT = { context: { silentErrors: true } } as const;

const PILL =
  'inline-flex min-h-9 shrink-0 items-center justify-center rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand focus-visible:ring-offset-2';

/** What the viewer's own relationship with a listed person became after acting on the row. */
type RowState = ProfileFriendViewerStatus | 'requested';

interface ProfileFriendsProps {
  /** Whose friends to list. Never the viewer: their own list is the /friends page. */
  userId: string;
}

/**
 * The Friends tab on someone else's profile.
 *
 * The server decides who may see the list (the person themself and their
 * friends, unless they turned it off) and leaves out blocked and closed
 * accounts, so this component only draws the answer: a list, or one neutral
 * message when the list is not open to the viewer. Mutual friends come first.
 *
 * Read with `no-cache`: another person's friends never belong in the persisted
 * Apollo cache.
 */
export default function ProfileFriends({ userId }: ProfileFriendsProps) {
  const t = useTranslations('profile.friends');
  const tPage = useTranslations('friendsPage');
  const tIdentity = useTranslations('common.identity');
  const client = useApolloClient();

  const first = useQuery<ProfileFriendsData, ProfileFriendsVars>(PROFILE_FRIENDS, {
    variables: { userId, limit: PAGE },
    fetchPolicy: 'no-cache',
    notifyOnNetworkStatusChange: true,
    ...SILENT,
  });

  const [more, setMore] = useState<ProfileFriend[]>([]);
  const [moreCursor, setMoreCursor] = useState<string | null | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [rowState, setRowState] = useState<Readonly<Record<string, RowState>>>({});

  const page = first.data?.profileFriends;
  const items = [...(page?.items ?? []), ...more];
  // Until a second page loads, the first page's cursor says whether there is more.
  const nextCursor = moreCursor === undefined ? page?.nextCursor : moreCursor;

  const retry = () => {
    setMore([]);
    setMoreCursor(undefined);
    setMoreFailed(false);
    void first.refetch();
  };

  const loadMore = async () => {
    if (loadingMore || !nextCursor) return;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const r = await client.query<ProfileFriendsData, ProfileFriendsVars>({
        query: PROFILE_FRIENDS,
        variables: { userId, limit: PAGE, cursor: nextCursor },
        fetchPolicy: 'no-cache',
        ...SILENT,
      });
      const next = r.data?.profileFriends;
      if (!next || next.access !== 'ALLOWED') {
        setMoreFailed(true);
        return;
      }
      setMore((prev) => {
        const seen = new Set([...(page?.items ?? []), ...prev].map((f) => f.userId));
        return [...prev, ...next.items.filter((f) => !seen.has(f.userId))];
      });
      setMoreCursor(next.nextCursor ?? null);
    } catch {
      setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const heading = (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h3 className="text-lg font-semibold">{t('title')}</h3>
      {typeof page?.total === 'number' && page.total > 0 ? (
        <span className="rounded-full bg-surface-subtle px-2 py-1 text-xs text-text-secondary">{page.total}</span>
      ) : null}
    </div>
  );

  if (first.loading && !page) {
    return (
      <div className="p-4">
        {heading}
        <div role="status" className="flex flex-col items-center gap-2 py-10">
          <Spinner className="size-6 text-text-brand" />
          <span className="text-sm text-text-secondary">{t('loading')}</span>
        </div>
      </div>
    );
  }

  if (!page) {
    return (
      <ErrorState
        title={t('loadFailedTitle')}
        description={tPage('loadFailed')}
        retryLabel={tPage('retry')}
        onRetry={retry}
        retrying={first.loading}
      />
    );
  }

  if (page.access !== 'ALLOWED') {
    // One neutral message per reason. HIDDEN covers "not friends" AND "blocked"
    // on purpose: the wording must not tell a blocked person they are blocked.
    const copy =
      page.access === 'PRIVATE'
        ? { title: t('privateTitle'), description: t('privateDescription') }
        : page.access === 'NOT_FOUND'
          ? { title: t('unavailableTitle'), description: undefined }
          : { title: t('hiddenTitle'), description: t('hiddenDescription') };
    return <EmptyState icon={Lock} title={copy.title} description={copy.description} />;
  }

  if (items.length === 0) {
    return (
      <div className="p-4">
        {heading}
        <EmptyState size="sm" icon={Users} title={t('empty')} />
      </div>
    );
  }

  const actionsFor = (f: ProfileFriend) => {
    // Unknown statuses from a newer server fall through to "no action".
    const state: string = rowState[f.userId] ?? f.viewerStatus;
    if (state === 'requested' || state === 'pending_sent') {
      return <span className={`${PILL} border border-border-subtle text-text-secondary`}>{tPage('requested')}</span>;
    }
    let buttons: FriendButtonType[];
    let after: RowState;
    if (state === 'connected') {
      buttons = ['message'];
      after = 'connected';
    } else if (state === 'pending_received' && f.connectionId) {
      // Accept only: ignoring stays on the Requests page, where the whole request is shown.
      buttons = ['accept'];
      after = 'connected';
    } else if (state === 'none') {
      buttons = ['addFriend'];
      after = 'requested';
    } else {
      return null;
    }
    return (
      <FriendActionButtons
        userId={f.userId}
        connectionId={f.connectionId ?? ''}
        buttonsToShow={buttons}
        className="flex flex-wrap items-center justify-end gap-2"
        onConnectionAction={() => setRowState((s) => ({ ...s, [f.userId]: after }))}
      />
    );
  };

  const row = (f: ProfileFriend) => (
    <FriendPersonRow
      key={f.userId}
      userId={f.userId}
      username={f.username}
      name={displayName(f, tIdentity('unknownUser'))}
      avatarUrl={f.avatarUrl}
      actions={actionsFor(f)}
    />
  );

  // The server sends mutual friends first, page after page, so splitting the
  // loaded list keeps both groups in order.
  const mutual = items.filter((f) => f.isMutual);
  const others = items.filter((f) => !f.isMutual);

  return (
    <div className="p-4">
      {heading}

      {mutual.length > 0 ? (
        <section aria-labelledby="profile-friends-mutual">
          <h4 id="profile-friends-mutual" className="mt-2 text-sm font-semibold text-text-secondary">
            {t('mutualHeading')}
            {typeof page.mutualCount === 'number' && page.mutualCount > 0 ? ` · ${page.mutualCount}` : ''}
          </h4>
          <ul className="divide-y divide-border-subtle">{mutual.map(row)}</ul>
        </section>
      ) : null}

      {others.length > 0 ? (
        <section aria-labelledby={mutual.length > 0 ? 'profile-friends-others' : undefined} className={mutual.length > 0 ? 'mt-4' : undefined}>
          {mutual.length > 0 ? (
            <h4 id="profile-friends-others" className="text-sm font-semibold text-text-secondary">
              {t('othersHeading')}
            </h4>
          ) : null}
          <ul className="divide-y divide-border-subtle">{others.map(row)}</ul>
        </section>
      ) : null}

      {moreFailed ? (
        <p role="alert" className="mt-3 text-center text-sm text-text-secondary">
          {tPage('loadFailed')}
        </p>
      ) : null}

      {nextCursor ? (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className={`${PILL} border border-border-subtle bg-surface-default text-text-primary hover:bg-surface-subtle disabled:opacity-60`}
          >
            {loadingMore ? <Spinner className="size-4" /> : moreFailed ? tPage('retry') : tPage('loadMore')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
