'use client';

import type { ReactNode } from 'react';
import { BadgeCheck } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { useImageFallback } from '@/components/ui/ImageWithFallback';
import { profileUrl } from '@/lib/profileUrl';
import { toCdnUrl } from '@/lib/cdn';

function Avatar({ src }: { src?: string | null }) {
  const { src: resolved, onError } = useImageFallback(src ? toCdnUrl(src) : undefined, '/PROFILE.png');
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={resolved || '/PROFILE.png'} alt="" width={48} height={48} loading="lazy" onError={onError} className="size-12 shrink-0 rounded-full border border-border-subtle object-cover" />;
}

export interface FriendPersonRowProps {
  /** For the profile link only — never rendered as text. */
  userId: string;
  username?: string | null;
  /** Display name, already resolved (never an id). */
  name: string;
  avatarUrl?: string | null;
  /** Screen-reader label for the verified badge; the badge shows only when set. */
  verifiedLabel?: string;
  /** Second line: occupation · place. */
  about?: string;
  /** Brand-coloured third line: why this person is shown (e.g. mutual friends). */
  reason?: string;
  /** Right-hand actions. */
  actions?: ReactNode;
}

/**
 * One person in a divided people list: picture + name linking to their
 * profile, an optional about / reason line, and actions on the right. The row
 * of the `/friends` page, shared with the profile Friends tab.
 */
export function FriendPersonRow({ userId, username, name, avatarUrl, verifiedLabel, about, reason, actions }: FriendPersonRowProps) {
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <Link href={profileUrl({ username, userId })} prefetch={false} className="flex min-w-0 flex-1 basis-48 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand">
        <Avatar src={avatarUrl} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1">
            <span className="truncate text-base font-semibold text-text-primary hover:underline">{name}</span>
            {verifiedLabel && (
              <>
                <BadgeCheck className="size-4 shrink-0 text-text-brand" aria-hidden />
                <span className="sr-only">{verifiedLabel}</span>
              </>
            )}
          </span>
          {about && <span className="block truncate text-sm text-text-secondary">{about}</span>}
          {reason && <span className="block truncate text-sm font-medium text-text-brand">{reason}</span>}
        </span>
      </Link>
      {/* ButtonType2 is 12px on phones; keep the row actions at 14px or more. */}
      <div className="ml-auto flex min-w-0 shrink-0 items-center [&_button]:text-sm">{actions}</div>
    </li>
  );
}
