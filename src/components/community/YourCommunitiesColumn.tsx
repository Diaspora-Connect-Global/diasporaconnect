'use client';

import { useTranslations } from 'next-intl';
import { ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import {
  AssociationRailRow,
  CommunityRailRow,
  PendingRailRow,
  RAIL_CARD,
  RAIL_CARD_TITLE,
} from '@/components/community/CommunityRailRows';

export type JoinedCommunity = {
  id: string;
  name: string;
  description?: string | null;
  avatarUrl?: string | null;
  communityType?: { name: string; isEmbassy: boolean } | null;
};

export type JoinedAssociation = { id: string; name: string; avatarUrl?: string | null };

export type PendingCommunityRequest = { id: string; entityId: string; entityName: string };

/** How many associations the column lists before "Discover associations" takes over. */
const ASSOCIATION_PREVIEW = 5;

/**
 * Left column of the Community page: what the viewer belongs to. It took over
 * the lists the old left sidebar held — joined communities, pending join
 * requests and associations — and stacks above the main content on phones.
 *
 * Purely presentational: the page owns the queries (so ONE page loader covers
 * them) and the cancel-request mutation.
 */
export function YourCommunitiesColumn({
  communities,
  pendingRequests,
  associations,
  onCancelRequest,
  cancelling,
}: {
  communities: readonly JoinedCommunity[];
  pendingRequests: readonly PendingCommunityRequest[];
  associations: readonly JoinedAssociation[];
  onCancelRequest: (communityId: string) => Promise<void> | void;
  cancelling: boolean;
}) {
  const t = useTranslations('community');
  const tAssociations = useTranslations('home.associations');

  return (
    <aside aria-label={t('yourCommunities.title')} data-testid="your-communities" className="min-w-0 space-y-4">
      <section aria-labelledby="your-communities-joined" className={RAIL_CARD}>
        <h2 id="your-communities-joined" className={RAIL_CARD_TITLE}>
          {t('yourCommunities.title')}
        </h2>
        {communities.length ? (
          <ul className="max-h-[300px] overflow-y-auto scrollbar-hide lg:max-h-none">
            {communities.map((community) => (
              <CommunityRailRow
                key={community.id}
                id={community.id}
                name={community.name}
                avatarUrl={community.avatarUrl}
                typeName={community.communityType?.name}
              />
            ))}
          </ul>
        ) : (
          <p className="px-1 py-3 text-sm text-muted-foreground">{t('yourCommunities.empty')}</p>
        )}
      </section>

      {pendingRequests.length > 0 && (
        <section aria-labelledby="your-communities-pending" className={RAIL_CARD}>
          <h2 id="your-communities-pending" className={RAIL_CARD_TITLE}>
            {t('pendingRequestsTitle')}
          </h2>
          <ul className="max-h-[300px] overflow-y-auto scrollbar-hide">
            {pendingRequests.map((req) => (
              <PendingRailRow
                key={req.id}
                entityId={req.entityId}
                name={req.entityName}
                onCancel={() => onCancelRequest(req.entityId)}
                cancelling={cancelling}
              />
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="your-communities-associations" className={RAIL_CARD}>
        <h2 id="your-communities-associations" className={RAIL_CARD_TITLE}>
          {tAssociations('myAssociationsTitle')}
        </h2>
        {associations.length ? (
          <ul>
            {associations.slice(0, ASSOCIATION_PREVIEW).map((association) => (
              <AssociationRailRow key={association.id} id={association.id} name={association.name} avatarUrl={association.avatarUrl} />
            ))}
          </ul>
        ) : (
          <p className="px-1 py-2 text-sm text-muted-foreground">{tAssociations('noneJoined')}</p>
        )}
        <Link
          href="/association"
          prefetch={false}
          className="mt-1 flex items-center gap-1 rounded-lg px-1 py-2 text-sm font-medium text-text-brand hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
        >
          {tAssociations('discover')}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </section>
    </aside>
  );
}
