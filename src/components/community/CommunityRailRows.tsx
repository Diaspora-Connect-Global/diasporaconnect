'use client';

import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslations } from 'next-intl';
import { MoreHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { Link, useRouter } from '@/i18n/navigation';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ConfirmationModal } from '@/components/custom/confirmationModal';
import { useImageFallback } from '@/components/ui/ImageWithFallback';
import { LEAVE_COMMUNITY } from '@/services/gql/community';
import { useCommunityStore } from '@/store/useCommunityStore';
import { toCdnUrl } from '@/lib/cdn';

/*
 * Rows for the Community page's left column (16-17rem wide). The wide-page cards
 * spent most of that width on padding and a full-size button beside the name, so
 * names were cut to a few letters. Here the name gets the whole row and wraps to
 * two lines; status and actions sit underneath it or in a small icon button.
 */

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand';
const NAME = 'line-clamp-2 break-words text-sm font-medium leading-snug text-text-primary';

export const RAIL_CARD = 'rounded-2xl border border-border-subtle bg-surface-default p-3 shadow-sm';
export const RAIL_CARD_TITLE = 'px-1 pb-1 text-sm font-bold text-text-primary';

function RailAvatar({ src, fallback }: { src?: string | null; fallback: string }) {
  const { src: resolved, onError } = useImageFallback(src ? toCdnUrl(src) : undefined, fallback);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={resolved || fallback}
      alt=""
      width={40}
      height={40}
      loading="lazy"
      onError={onError}
      className="size-10 shrink-0 rounded-full border border-border-subtle object-cover"
    />
  );
}

/** A joined community: name (two lines), its type underneath, and a small menu. */
export function CommunityRailRow({
  id,
  name,
  avatarUrl,
  typeName,
}: {
  id: string;
  name: string;
  avatarUrl?: string | null;
  typeName?: string | null;
}) {
  const t = useTranslations('community');
  const router = useRouter();
  const setSelectedCommunity = useCommunityStore((s) => s.setSelectedCommunity);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [leaveCommunity, { loading: leaving }] = useMutation<{ leaveCommunity: { success: boolean } }>(LEAVE_COMMUNITY, {
    refetchQueries: ['ListMyJoinedCommunities', 'DiscoverCommunities'],
  });
  const href = `/community/${encodeURIComponent(id)}`;

  const leave = async () => {
    const result = await leaveCommunity({ variables: { communityId: id } }).catch(() => null);
    if (!result || result.error || !result.data?.leaveCommunity?.success) {
      toast.error(t('toasts.leaveFailed', { name }));
      return;
    }
    toast.success(t('toasts.leftCommunity', { name }));
    setConfirmOpen(false);
  };

  return (
    <li className="flex items-center gap-1 rounded-lg hover:bg-surface-subtle">
      <Link href={href} prefetch={false} title={name} className={`flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-2 ${FOCUS}`}>
        <RailAvatar src={avatarUrl} fallback="/GLOBE.png" />
        <span className="min-w-0 flex-1">
          <span className={NAME}>{name}</span>
          {typeName ? <span className="block truncate text-xs text-muted-foreground">{typeName}</span> : null}
        </span>
      </Link>
      {/* Non-modal: "Leave" opens a dialog, and a modal menu closing underneath it can leave the page unclickable. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={t('yourCommunities.rowMenu', { name })}
            className={`grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-surface-default hover:text-text-primary ${FOCUS}`}
          >
            <MoreHorizontal className="size-4" aria-hidden />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[12rem] bg-surface-default">
          <DropdownMenuItem onSelect={() => router.push(href)} className="text-text-primary">
            {t('viewCommunity')}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setSelectedCommunity(id);
              router.push('/');
            }}
            className="text-text-primary"
          >
            {t('openInHome')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setConfirmOpen(true)} className="text-text-danger">
            {t('leaveCommunity')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmationModal
        open={confirmOpen}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void leave()}
        title={t('leaveCommunityTitle')}
        description={t('leaveCommunityConfirm')}
        confirmText={t('leaveCommunity')}
        confirmVariant="destructive"
        isLoading={leaving}
      />
    </li>
  );
}

/** A join request awaiting approval: name (two lines), then the status and the cancel action under it. */
export function PendingRailRow({
  entityId,
  name,
  onCancel,
  cancelling,
}: {
  entityId: string;
  name: string;
  onCancel: () => Promise<void> | void;
  cancelling: boolean;
}) {
  const t = useTranslations('community');
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <li className="flex items-start gap-3 rounded-lg px-1 py-2">
      <RailAvatar fallback="/GLOBE.png" />
      <span className="min-w-0 flex-1">
        <Link href={`/community/${encodeURIComponent(entityId)}`} prefetch={false} title={name} className={`rounded-sm hover:text-text-brand ${FOCUS} ${NAME}`}>
          {name}
        </Link>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="rounded-full bg-surface-warning px-2 py-0.5 text-xs font-medium text-text-warning">
            {t('pendingBadge')}
          </span>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            disabled={cancelling}
            className={`rounded-sm text-xs font-medium text-text-danger hover:underline disabled:opacity-60 ${FOCUS}`}
          >
            {t('actions.cancelRequest')}
          </button>
        </span>
      </span>
      <ConfirmationModal
        open={confirmOpen}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={async () => {
          await onCancel();
          setConfirmOpen(false);
        }}
        title={t('cancelRequestTitle')}
        description={t('cancelRequestConfirm', { name })}
        confirmText={t('actions.cancelRequest')}
        confirmVariant="destructive"
        isLoading={cancelling}
      />
    </li>
  );
}

/** A joined association: the same row as a community, without the menu. */
export function AssociationRailRow({ id, name, avatarUrl }: { id: string; name: string; avatarUrl?: string | null }) {
  return (
    <li>
      <Link
        href={`/association/${encodeURIComponent(id)}`}
        prefetch={false}
        title={name}
        className={`flex items-center gap-3 rounded-lg px-1 py-2 hover:bg-surface-subtle ${FOCUS}`}
      >
        <RailAvatar src={avatarUrl} fallback="/ASSOCIATION.png" />
        <span className={`min-w-0 flex-1 ${NAME}`}>{name}</span>
      </Link>
    </li>
  );
}
