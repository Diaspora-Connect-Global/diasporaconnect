'use client';

import { useMemo } from 'react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@apollo/client/react';
import { useUpcomingRegistrations } from '@/hooks/redesign/useUpcomingRegistrations';
import { useHostedEvents } from '@/hooks/useHostedEvents';
import { useMyCircleInvitations } from '@/components/circles/invitations';
import { statusBucket } from '@/components/community/embassy/tabs/requestStatus';
import { useUserStore } from '@/store/useUserStore';
import { formatMinorExact } from '@/lib/compensation';
import { isOpenStatus } from '@/lib/orgApplication';
import { GET_USER_APPLICATIONS, MY_OPPORTUNITIES } from '@/services/gql/opportunities';
import { USER_EVENTS, type UserEventsData } from '@/services/gql/events';
import { GET_MY_VENDOR } from '@/services/gql/vendor';
import { MY_ORDERS } from '@/services/gql/marketplace';
import type { MyOrdersResponse } from '@/services/gql/types/marketplace';
import { GET_ALL_PENDING_CONNECTIONS } from '@/services/gql/connection';
import { MY_SERVICE_REQUESTS, type MyServiceRequestsResponse } from '@/services/gql/embassyServices';
import { GET_MY_PENDING_REQUESTS, type MyPendingRequestsData } from '@/services/gql/requests';
import { MY_ORG_APPLICATIONS, type OrgApplicationStatus } from '@/services/gql/orgApplications';
import { MY_PAYMENT_INTENTS } from '@/services/gql/payments';
import {
  MORE_ORDERS_TO_CONFIRM,
  MORE_SAVED_COUNTS,
  MORE_SHOP_NEW_ORDERS,
  type MoreOrdersToConfirmData,
  type MoreSavedCountsData,
  type MoreShopNewOrdersData,
} from '@/services/gql/moreCounts';
import { STUFF_LINKS, STUFF_ORDER, type StuffKey } from './moreLinks';

/** Never a toast or an error screen: a row whose data failed simply does not show. */
const SILENT = { context: { silentErrors: true } } as const;
const LIVE = { fetchPolicy: 'cache-and-network', ...SILENT } as const;
const CACHED = { fetchPolicy: 'cache-first', ...SILENT } as const;

/** Statuses of a purchase that is still going (the buyer may still have to do something). */
const OPEN_ORDER = new Set(['CREATED', 'PAID', 'IN_PROGRESS', 'SHIPPED', 'DELIVERED', 'DISPUTED']);
/** Application still waiting for a decision. */
const OPEN_APPLICATION = new Set(['PENDING', 'REVIEWING']);
/** A seller account that exists (any state but "never started"). */
const SHOP_STATES = new Set(['REGISTERED', 'AWAITING_KYC', 'KYC_UNDER_REVIEW', 'VERIFIED', 'ACTIVE', 'SUSPENDED', 'BANNED']);
const RECENT_DECISION_MS = 30 * 24 * 60 * 60 * 1000;

export type StuffRow = {
  key: StuffKey;
  href: string;
  detail: string;
  /** A short count of what needs the viewer; `warning` when money or a deadline is involved. */
  pill?: { text: string; tone: 'brand' | 'warning' };
};

type ApplicationsData = { userApplications?: { applications?: Array<{ status?: string | null; updatedAt?: string | null }> | null } | null };
type PostedData = { myOpportunities?: { total?: number | null; opportunities?: Array<{ deadline?: string | null; applicationCount?: number | null }> | null } | null };
type VendorData = { getMyVendor?: { id?: string | null; displayName?: string | null; status?: string | null } | null };
type PendingConnectionsData = { getPendingConnections?: { connections?: Array<{ requesterId?: string | null; receiverId?: string | null }> | null } | null };
type OrgApplicationsData = { myOrgApplications?: Array<{ name?: string | null; status: OrgApplicationStatus }> | null };
type PaymentsData = { myPaymentIntents?: { payment_intents?: Array<{ status?: string | null; gross_amount?: number | null; currency?: string | null; created_at?: string | null }> | null } | null };

/**
 * What the viewer really has going on, one row per kind, in a fixed order. Every row
 * comes from a live query and is left out when there is nothing to show; a viewer with
 * nothing gets an empty list and the page hides the section. Also reports whether the
 * viewer already sells and already applied for an organisation ("Start something").
 *
 * Query variables match the pages these rows lead to, so the cache is shared both ways.
 */
export function useYourStuff(): { rows: StuffRow[]; isSeller: boolean; hasOrgApplication: boolean; startKnown: boolean } {
  const t = useTranslations('more.stuff');
  const format = useFormatter();
  const locale = useLocale();
  const myUserId = useUserStore((s) => s.user?.userId);

  const applications = useQuery<ApplicationsData>(GET_USER_APPLICATIONS, { variables: { limit: 50, offset: 0 }, ...LIVE });
  const posted = useQuery<PostedData>(MY_OPPORTUNITIES, { variables: { status: 'PUBLISHED', limit: 20, offset: 0 }, ...LIVE });
  const { events: tickets } = useUpcomingRegistrations(3);
  const userEvents = useQuery<UserEventsData>(USER_EVENTS, CACHED);
  const hosted = useHostedEvents();
  const vendor = useQuery<VendorData>(GET_MY_VENDOR, CACHED);
  const vendorStatus = vendor.data?.getMyVendor?.status?.toUpperCase() ?? '';
  const isSeller = Boolean(vendor.data?.getMyVendor?.id) && SHOP_STATES.has(vendorStatus);
  const shopOrders = useQuery<MoreShopNewOrdersData>(MORE_SHOP_NEW_ORDERS, { ...LIVE, skip: !isSeller });
  const orders = useQuery<MyOrdersResponse>(MY_ORDERS, { variables: { page: 1, limit: 20 }, ...LIVE });
  const toConfirm = useQuery<MoreOrdersToConfirmData>(MORE_ORDERS_TO_CONFIRM, LIVE);
  const connections = useQuery<PendingConnectionsData>(GET_ALL_PENDING_CONNECTIONS, { variables: { limit: 100, offset: 0 }, ...LIVE });
  const serviceRequests = useQuery<MyServiceRequestsResponse>(MY_SERVICE_REQUESTS, LIVE);
  const memberships = useQuery<MyPendingRequestsData>(GET_MY_PENDING_REQUESTS, LIVE);
  const { pending: invitations } = useMyCircleInvitations();
  const orgApps = useQuery<OrgApplicationsData>(MY_ORG_APPLICATIONS, LIVE);
  const saved = useQuery<MoreSavedCountsData>(MORE_SAVED_COUNTS, LIVE);
  const payments = useQuery<PaymentsData>(MY_PAYMENT_INTENTS, { variables: { page: 1, limit: 20 }, ...LIVE });

  const orgApplications = useMemo(() => orgApps.data?.myOrgApplications ?? [], [orgApps.data]);
  const hasOrgApplication = orgApplications.some((a) => !['REJECTED', 'WITHDRAWN', 'SPAM'].includes(a.status));
  // "Start something" waits for both answers, so a seller never sees "Sell on DiaspoPlug" flash up and vanish.
  const startKnown = (vendor.data !== undefined || !vendor.loading) && (orgApps.data !== undefined || !orgApps.loading);

  const rows = useMemo<StuffRow[]>(() => {
    const now = Date.now();
    const shortDate = (iso: string) => format.dateTime(new Date(iso), { weekday: 'short', day: 'numeric', month: 'short' });
    const out: Partial<Record<StuffKey, Omit<StuffRow, 'key' | 'href'>>> = {};

    // Applications waiting for a decision, plus offers accepted in the last 30 days.
    const apps = applications.data?.userApplications?.applications ?? [];
    const openApps = apps.filter((a) => OPEN_APPLICATION.has(String(a.status ?? '').toUpperCase())).length;
    const accepted = apps.filter(
      (a) => String(a.status ?? '').toUpperCase() === 'ACCEPTED' && a.updatedAt && now - new Date(a.updatedAt).getTime() < RECENT_DECISION_MS,
    ).length;
    if (openApps > 0 || accepted > 0) {
      out.applications = {
        detail: openApps > 0 ? t('applications.open', { count: openApps }) : t('applications.none'),
        pill: accepted > 0 ? { text: t('applications.accepted', { count: accepted }), tone: 'brand' } : undefined,
      };
    }

    // Published listings whose deadline has not passed.
    const listings = (posted.data?.myOpportunities?.opportunities ?? []).filter((o) => !o.deadline || new Date(o.deadline).getTime() > now);
    if (listings.length > 0) {
      const applicants = listings.reduce((sum, o) => sum + Math.max(0, o.applicationCount ?? 0), 0);
      out.posted = {
        detail:
          applicants > 0
            ? `${t('posted.open', { count: listings.length })} · ${t('posted.applicants', { count: applicants })}`
            : t('posted.open', { count: listings.length }),
      };
    }

    const next = tickets[0];
    if (next) {
      out.tickets = { detail: t('tickets.next', { title: next.title, date: shortDate(next.startAt) }) };
    }

    const hostedNext = hosted.events[0];
    if (hostedNext) {
      const more = hosted.events.length;
      out.hosting = {
        detail:
          more > 1
            ? `${t('hosting.next', { title: hostedNext.title, date: shortDate(hostedNext.startAt) })} · ${t('hosting.upcoming', { count: more })}`
            : t('hosting.next', { title: hostedNext.title, date: shortDate(hostedNext.startAt) }),
      };
    }

    if (isSeller) {
      const fresh = shopOrders.data?.listVendorOrders?.totalCount ?? 0;
      out.shop = {
        detail: vendor.data?.getMyVendor?.displayName?.trim() || t('shop.fallback'),
        pill: fresh > 0 ? { text: t('shop.newOrders', { count: fresh }), tone: 'brand' } : undefined,
      };
    }

    const openOrders = (orders.data?.myOrders?.orders ?? []).filter((o) => OPEN_ORDER.has(String(o.status ?? '').toUpperCase())).length;
    const confirmCount = toConfirm.data?.myOrders?.total ?? 0;
    if (openOrders > 0 || confirmCount > 0) {
      out.orders = {
        detail: t('orders.open', { count: Math.max(openOrders, confirmCount) }),
        pill: confirmCount > 0 ? { text: t('orders.toConfirm', { count: confirmCount }), tone: 'warning' } : undefined,
      };
    }

    // Requests: connection requests (to answer, and sent), open service requests, pending joins.
    const conns = connections.data?.getPendingConnections?.connections ?? [];
    const received = myUserId ? conns.filter((c) => c.receiverId === myUserId).length : 0;
    const sent = myUserId ? conns.filter((c) => c.requesterId === myUserId).length : 0;
    const openServices = (serviceRequests.data?.myServiceRequests ?? []).filter((r) => {
      const b = statusBucket(r?.status ?? '');
      return b === 'pending' || b === 'review';
    }).length;
    const joins = (memberships.data?.getMyPendingRequests ?? []).length;
    const parts = [
      received + sent > 0 ? t('requests.connections', { count: received + sent }) : null,
      openServices > 0 ? t('requests.services', { count: openServices }) : null,
      joins > 0 ? t('requests.joins', { count: joins }) : null,
    ].filter((p): p is string => Boolean(p));
    if (parts.length > 0) {
      out.requests = {
        detail: parts.join(' · '),
        pill: received > 0 ? { text: t('requests.waiting', { count: received }), tone: 'brand' } : undefined,
      };
    }

    if (invitations.length > 0) {
      out.invitations = {
        detail: t('invitations.detail'),
        pill: { text: t('invitations.waiting', { count: invitations.length }), tone: 'brand' },
      };
    }

    // An organisation application still being looked at (or waiting for the applicant's changes).
    const openApp = orgApplications.find((a) => isOpenStatus(a.status));
    if (openApp) {
      const changes = openApp.status === 'CHANGES_REQUESTED';
      out.orgApplication = {
        detail: openApp.name?.trim() ? t('orgApplication.named', { name: openApp.name.trim() }) : t('orgApplication.unnamed'),
        pill: { text: changes ? t('orgApplication.changes') : t('orgApplication.review'), tone: changes ? 'warning' : 'brand' },
      };
    }

    const savedTotal =
      Math.max(0, saved.data?.savedPosts?.total ?? 0) +
      Math.max(0, saved.data?.getSavedOpportunities?.total ?? 0) +
      (userEvents.data?.userEvents?.saved ?? []).length;
    if (savedTotal > 0) out.saved = { detail: t('saved.detail', { count: savedTotal }) };

    // Wallet: the last payment that went through; nothing paid yet means no row.
    const lastPaid = (payments.data?.myPaymentIntents?.payment_intents ?? [])
      .filter((p) => p.status === 'CONFIRMED' && p.created_at)
      .sort((a, b) => new Date(b.created_at!).getTime() - new Date(a.created_at!).getTime())[0];
    if (lastPaid) {
      out.wallet = {
        detail: t('wallet.last', {
          amount: formatMinorExact(Math.max(0, lastPaid.gross_amount ?? 0), lastPaid.currency, locale),
          date: format.dateTime(new Date(lastPaid.created_at!), { day: 'numeric', month: 'short' }),
        }),
      };
    }

    return STUFF_ORDER.flatMap((key) => {
      const row = out[key];
      return row ? [{ key, href: STUFF_LINKS[key], ...row }] : [];
    });
  }, [
    t,
    format,
    locale,
    myUserId,
    applications.data,
    posted.data,
    tickets,
    hosted.events,
    isSeller,
    vendor.data,
    shopOrders.data,
    orders.data,
    toConfirm.data,
    connections.data,
    serviceRequests.data,
    memberships.data,
    invitations,
    orgApplications,
    saved.data,
    userEvents.data,
    payments.data,
  ]);

  return { rows, isSeller, hasOrgApplication, startKnown };
}
