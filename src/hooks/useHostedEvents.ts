'use client';

import { useEffect, useMemo, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { GET_EVENTS_BY_OWNER, type Event } from '@/services/gql/events';
import { useAdminOrganisers } from '@/hooks/useAdminOrganisers';
import { isEventOpen } from '@/lib/eventTiming';

/**
 * Upcoming events of the communities and associations the viewer administers:
 * on this platform only an organisation's admins create events, and the event
 * belongs to the organisation, so "events I am hosting" means these.
 *
 * Bounded: at most MAX_ORGANISERS organisations, one small page each. The
 * server answers newest start first, so a page of PAGE holds the upcoming ones
 * (an organisation with more than PAGE events still to come shows its PAGE
 * furthest-out; the Hosting tab says how many it found, never "all").
 * A failed organisation counts as having none; nothing here ever shows an error.
 */
const MAX_ORGANISERS = 5;
const PAGE = 10;

type OwnerEventsData = { getEventsByOwner?: { events?: Event[] | null } | null };

export function useHostedEvents(): { events: Event[]; loading: boolean; isOrganiser: boolean } {
  const client = useApolloClient();
  const { organisers, loading: organisersLoading } = useAdminOrganisers();
  const targets = useMemo(() => organisers.slice(0, MAX_ORGANISERS), [organisers]);
  const key = targets.map((o) => `${o.kind}:${o.id}`).join('|');
  const [state, setState] = useState<{ key: string; events: Event[] } | null>(null);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    void Promise.all(
      targets.map((o) =>
        client
          .query<OwnerEventsData>({
            query: GET_EVENTS_BY_OWNER,
            variables: { ownerId: o.id, ownerType: o.kind, limit: PAGE, offset: 0 },
            fetchPolicy: 'cache-first',
            context: { silentErrors: true },
          })
          .then((res) => res.data?.getEventsByOwner?.events ?? [])
          .catch(() => [] as Event[]),
      ),
    ).then((lists) => {
      if (cancelled) return;
      const now = Date.now();
      const seen = new Set<string>();
      const events = lists
        .flat()
        .filter((e) => e && e.id && e.startAt && !seen.has(e.id) && seen.add(e.id) && isEventOpen(e, now))
        .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
      setState({ key, events });
    });
    return () => {
      cancelled = true;
    };
    // `targets` is derived from `key`; depending on `key` alone keeps one fetch per set of organisers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, key]);

  const events = state && state.key === key ? state.events : [];
  const loading = organisersLoading || (key !== '' && state?.key !== key);
  return { events, loading, isOrganiser: targets.length > 0 };
}
