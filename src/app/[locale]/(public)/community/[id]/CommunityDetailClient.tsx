'use client';

import { VerifiedBadge } from '@/components/custom/VerifiedBadge';
import { useState, useEffect } from 'react';
import { formatDateProximity } from '@/macros/time';
import AboutCommunity from '@/components/cards/community/AboutCommunity';
import { ButtonType1 } from '@/components/custom/button';
import { PeopleYouMayKnow } from '@/components/home/PeopleYouMayKnow';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { Link } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import FeedCardWithReply from '@/components/cards/FeedCardWithReply';
import { useQuery, useMutation } from '@apollo/client/react';
import { toast } from 'sonner';
import { readMutationOutcome, refusalMessageKey } from '@/lib/mutationOutcome';
import {
  GET_COMMUNITY_DETAILS,
  CHECK_COMMUNITY_MEMBERSHIP,
  REQUEST_MEMBERSHIP_COMMUNITY,
  LEAVE_COMMUNITY,
  CANCEL_JOIN_REQUEST_COMMUNITY,
  type CommunityJoinPolicy,
  type CommunityPaymentType,
  type CommunityVisibility,
} from '@/services/gql/community';
import AccessSettingsForm from '@/components/cards/AccessSettingsForm';
import AccessBadges from '@/components/cards/AccessBadges';
import { CommunityTypeBadge } from '@/components/cards/CommunityTypeBadge';
import { resolveCommunityView } from '@/lib/communityView';
import { EmbassyCommunityView } from '@/components/community/embassy/EmbassyCommunityView';
import { MembershipPaymentModal } from '@/components/memberships/MembershipPaymentModal';
import {
  toJoinPolicy,
  type AccessProfile,
  type Visibility,
  type JoinPolicy,
  type PaymentType,
  type MembershipEntity,
  type RequestMembershipResult,
  type SubscriptionPeriod,
} from '@/types/membership';
import {
  GET_FEED,
  ADD_ENGAGEMENT,
  REMOVE_ENGAGEMENT,
  CREATE_COMMENT,
  type AddEngagementData,
  type RemoveEngagementData,
  type CreateCommentData,
} from '@/services/gql/postsFeed';
import type { Attachment } from '@/services/gql/types/postsFeed';
import { deriveKindDelta, type ReactionKind } from '@/components/reactions/reactionAdapter';
import { splitPostAttachments } from '@/lib/normalizeFeedPost';
import { ConfirmationModal } from '@/components/custom/confirmationModal';
import { buildMentionMap, type MentionInputItem } from '@/components/custom/richTextRenderer';
import { toCdnUrl } from '@/lib/cdn';
import PageLoader from '@/components/custom/PageLoader';
import { LockedCommunityPreview, SignInToViewCommunity } from '@/components/community/LockedCommunityPreview';
import { useAuthStore } from '@/store/useAuthStore';
import { isCommunityContentLockedError } from '@/lib/communityLock';

interface CommunityDetails {
  id: string;
  name: string;
  isVerified?: boolean | null;
  description?: string;
  communityRules?: string | null;
  avatarUrl?: string;
  bannerUrl?: string | null;
  memberCount?: number;
  createdAt?: string;
  visibility?: CommunityVisibility | string;
  joinPolicy?: CommunityJoinPolicy;
  paymentType?: CommunityPaymentType | null;
  priceAmount?: number | null;
  priceCurrency?: string | null;
  defaultGroupId?: string | null;
  membershipStatus?: string | null;
  /** Server verdict: true → preview only; every content field is null/[]. */
  isContentLocked?: boolean;
  enabledServices?: string[] | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  address?: string | null;
  locationCountry?: string | null;
  communityType?: { name: string; isEmbassy: boolean } | null;
  embassyProfile?: {
    country?: string | null;
    countryCode?: string | null;
    flagUrl?: string | null;
    isOfficial?: boolean | null;
    tagline?: string | null;
    city?: string | null;
    addressLine?: string | null;
    phone?: string | null;
    email?: string | null;
    mapUrl?: string | null;
    officeHours?: string | null;
    emergencyLine?: string | null;
  } | null;
}

interface GetCommunityDetailsResponse {
  getCommunity: CommunityDetails;
}

interface FeedPost {
  id: string;
  text: string;
  authorId: string;
  authorType: string;
  createdAt: string;
  visibility?: string;
  mentions?: { handle: string; displayName?: string; entityId: string }[];
  engagementCounts: {
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    // Per-reaction counts from the `FullPost` fragment GET_FEED selects.
    // OPTIONAL, and undefined means NOT MEASURED — never zero. The card
    // withholds the itemised breakdown entirely rather than presenting an
    // inference as a measurement, so these must stay undefined when the
    // gateway did not return them.
    happy?: number;
    hopeful?: number;
    sad?: number;
  };
  userEngagement: {
    hasLiked: boolean;
    hasSaved: boolean;
    hasShared?: boolean;
    // WHICH reaction the server recorded. `null` beside `hasLiked: true` is a
    // pre-migration untyped like — displayed as Happy, never written back as
    // HAPPY.
    myReaction?: ReactionKind | null;
  };
  categories?: string[];
  attachments?: Attachment[];
}

interface GetFeedResponse {
  feed: {
    total: number;
    posts: FeedPost[];
  };
}

const ACTIVE = 'ACTIVE';
const PENDING = 'PENDING';
const SUSPENDED = 'SUSPENDED';
const MEMBER = 'MEMBER';

/** Statuses that mean the current user is a member (backend may return ACTIVE, MEMBER, JOINED, APPROVED, etc.) */
const MEMBER_STATUSES = new Set([ACTIVE, MEMBER, 'JOINED', 'APPROVED'].map((s) => s.toUpperCase()));
function isMemberStatus(status: string | null | undefined): boolean {
  if (status == null || status === '') return false;
  return MEMBER_STATUSES.has(String(status).toUpperCase());
}

export default function CommunityDetailPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const communityId = params.id as string;
  const showSettings = searchParams.get('settings') === '1';

  const t = useTranslations('community');
  const tActions = useTranslations('actions');
  const tJoinModal = useTranslations('home.joinModal');
  // Root-scoped on purpose: `refusalMessageKey` returns a FULLY QUALIFIED
  // key path (e.g. 'community.errors.not_found'), so it must be handed to an
  // UNSCOPED translator or next-intl prefixes the scope and resolves nothing.
  const tRoot = useTranslations();

  // A PRIVATE community resolves to nothing for a signed-out visitor (the server
  // does not disclose that it exists), so "not found" + signed out = offer to
  // sign in. Auth lives in localStorage: decide only after hydration.
  const [authHydrated, setAuthHydrated] = useState(false);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated());
  useEffect(() => {
    const unsubscribe = useAuthStore.persist.onFinishHydration(() => setAuthHydrated(true));
    if (useAuthStore.persist.hasHydrated()) setAuthHydrated(true);
    return unsubscribe;
  }, []);

  const {
    data: detailsData,
    loading: detailsLoading,
    refetch: refetchDetails,
  } = useQuery<GetCommunityDetailsResponse>(
    GET_COMMUNITY_DETAILS,
    {
      variables: { communityId },
      fetchPolicy: 'cache-and-network',
    }
  );

  const { data: membershipData } = useQuery<{ checkCommunityMembership: { isMember: boolean } }>(
    CHECK_COMMUNITY_MEMBERSHIP,
    {
      variables: { communityId },
      fetchPolicy: 'cache-and-network',
      skip: !communityId,
    }
  );

  // Members-only content: never fired until the detail query has resolved AND
  // the server says the content is unlocked (strictly `false` — a missing or
  // still-loading verdict keeps it off). Every other content query on this page
  // (tabs, members, events, ...) lives inside EmbassyCommunityView, which is
  // only mounted in the unlocked branch, so this is the one query owned here.
  const contentUnlocked = detailsData?.getCommunity?.isContentLocked === false;

  const { data: feedData, loading: feedLoading, error: feedError } = useQuery<GetFeedResponse>(GET_FEED, {
    variables: {
      input: {
        type: 'COMMUNITY',
        communityId,
        limit: 20,
        offset: 0,
      },
    },
    skip: !contentUnlocked,
  });

  // Membership lapsed since the detail was cached (removed, banned, expired):
  // the feed refuses with the lock code. Re-read the detail so the page flips
  // to the preview instead of showing an empty feed.
  useEffect(() => {
    if (feedError && isCommunityContentLockedError(feedError)) {
      void refetchDetails();
    }
  }, [feedError, refetchDetails]);

  const [requestMembershipMutation, { loading: joinLoading }] = useMutation(REQUEST_MEMBERSHIP_COMMUNITY, {
    refetchQueries: [
      { query: GET_COMMUNITY_DETAILS, variables: { communityId } },
      { query: CHECK_COMMUNITY_MEMBERSHIP, variables: { communityId } },
    ],
  });

  const [leaveCommunity, { loading: leaveLoading }] = useMutation(LEAVE_COMMUNITY, {
    refetchQueries: [
      { query: GET_COMMUNITY_DETAILS, variables: { communityId } },
      { query: CHECK_COMMUNITY_MEMBERSHIP, variables: { communityId } },
    ],
  });

  const [cancelJoinRequest, { loading: cancelLoading }] = useMutation(CANCEL_JOIN_REQUEST_COMMUNITY, {
    refetchQueries: [
      { query: GET_COMMUNITY_DETAILS, variables: { communityId } },
      { query: CHECK_COMMUNITY_MEMBERSHIP, variables: { communityId } },
    ],
  });

  const [addEngagement] = useMutation<AddEngagementData>(ADD_ENGAGEMENT);
  const [removeEngagement] = useMutation<RemoveEngagementData>(REMOVE_ENGAGEMENT);
  const [createComment] = useMutation<CreateCommentData>(CREATE_COMMENT);

  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [localPosts, setLocalPosts] = useState<FeedPost[]>([]);

  useEffect(() => {
    if (feedData?.feed?.posts) setLocalPosts(feedData.feed.posts);
  }, [feedData]);

  const updatePostCounts = (
    postId: string,
    delta: {
      likes?: number; comments?: number; shares?: number; saves?: number;
      hasLiked?: boolean; hasSaved?: boolean; hasShared?: boolean;
      // Per-kind deltas + the absolute reaction. They travel together with
      // `hasLiked` in ONE call — see `handleReact`.
      happy?: number; hopeful?: number; sad?: number;
      myReaction?: ReactionKind | null;
    }
  ) => {
    setLocalPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              engagementCounts: {
                // The spread is load-bearing: this literal REPLACES the whole
                // object, so without it the first optimistic tap strips
                // happy/hopeful/sad off the post and the reaction cluster
                // collapses for the rest of the session.
                ...p.engagementCounts,
                // A per-kind delta only applies to a bucket the server actually
                // reported. Creating one from undefined would invent a measured
                // breakdown out of a single optimistic tap.
                ...(delta.happy !== undefined && p.engagementCounts.happy !== undefined
                  ? { happy: Math.max(0, p.engagementCounts.happy + delta.happy) }
                  : {}),
                ...(delta.hopeful !== undefined && p.engagementCounts.hopeful !== undefined
                  ? { hopeful: Math.max(0, p.engagementCounts.hopeful + delta.hopeful) }
                  : {}),
                ...(delta.sad !== undefined && p.engagementCounts.sad !== undefined
                  ? { sad: Math.max(0, p.engagementCounts.sad + delta.sad) }
                  : {}),
                likes: p.engagementCounts.likes + (delta.likes ?? 0),
                comments: p.engagementCounts.comments + (delta.comments ?? 0),
                shares: p.engagementCounts.shares + (delta.shares ?? 0),
                saves: p.engagementCounts.saves + (delta.saves ?? 0),
              },
              userEngagement: {
                ...p.userEngagement,
                ...(delta.hasLiked !== undefined ? { hasLiked: delta.hasLiked } : {}),
                ...(delta.hasSaved !== undefined ? { hasSaved: delta.hasSaved } : {}),
                ...(delta.hasShared !== undefined ? { hasShared: delta.hasShared } : {}),
                // WHICH reaction, carried optimistically alongside hasLiked.
                // Tested against `undefined`, not truthiness: `null` is a REAL
                // value here (the viewer cleared their reaction), and treating
                // it as "no opinion" would leave the old kind selected.
                ...(delta.myReaction !== undefined ? { myReaction: delta.myReaction } : {}),
              },
            }
          : p
      )
    );
  };

  /**
   * The reaction write for the embassy feed, owned HERE rather than in
   * `EmbassyFeedList`.
   *
   * It has to live above `EmbassyCommunityView`, because that component picks
   * its tab with a `switch` and UNMOUNTS the list on every tab change — state
   * held inside the list would lose the viewer's just-made reaction the moment
   * they looked at another tab. `localPosts` is this component's own state, two
   * levels above that switch, and a tab change is a same-route `?tab=` soft
   * navigation which does not remount it.
   *
   * Apollo runs `errorPolicy: 'all'`, so a REFUSED mutation RESOLVES with
   * `data: null` and the catch below never fires — only a transport failure
   * reaches it. The optimistic update is therefore gated on
   * `readMutationOutcome`, or a refused reaction sits on screen looking
   * successful.
   */
  const handleReact = async (
    postId: string,
    op: 'add' | 'remove',
    reaction: ReactionKind | null,
    delta: number,
    // The RAW prior `myReaction`, NOT the card's derived selection. They differ
    // for a pre-migration untyped like, where the derived value reports HAPPY
    // for display — rolling back with it would claim a reaction type the row
    // never had, turning a refused mutation into a silent data change.
    previousReaction: ReactionKind | null,
  ) => {
    const adding = op === 'add';
    // A SWITCH (Happy→Sad) sends delta 0 — the server updates the LIKE row in
    // place, so the total must not move. What hasLiked was BEFORE this change:
    //   remove           -> was reacted
    //   add with delta 0 -> a switch, so was already reacted
    //   add with delta 1 -> a first reaction, so was not
    const wasReacted = !adding || delta === 0;
    // A SWITCH moves one count between buckets and leaves the total alone.
    // `previousReaction` null is a pre-migration untyped like, which belongs to
    // no bucket — nothing is decremented and the untyped remainder shrinks by
    // one on its own. That is correct.
    const kindDelta = deriveKindDelta(previousReaction, reaction, adding);
    const toCountsDelta = (d: typeof kindDelta) => ({
      ...(d.HAPPY !== undefined ? { happy: d.HAPPY } : {}),
      ...(d.HOPEFUL !== undefined ? { hopeful: d.HOPEFUL } : {}),
      ...(d.SAD !== undefined ? { sad: d.SAD } : {}),
    });
    const invert = (d: typeof kindDelta) =>
      Object.fromEntries(Object.entries(d).map(([k, v]) => [k, -v])) as typeof kindDelta;

    // ONE update. `myReaction` and the per-kind counts travel WITH `hasLiked`,
    // forwards and on rollback: splitting them tells the card "you reacted"
    // while leaving it to guess which (it guesses Happy — the "first tap always
    // selects Happy" bug), or leaves the old kind in the breakdown beside the
    // new one with a doubled total.
    updatePostCounts(postId, {
      likes: delta,
      hasLiked: adding,
      myReaction: adding ? reaction : null,
      ...toCountsDelta(kindDelta),
    });
    const rollback = () =>
      updatePostCounts(postId, {
        likes: -delta,
        hasLiked: wasReacted,
        myReaction: previousReaction,
        ...toCountsDelta(invert(kindDelta)),
      });

    try {
      const result = adding
        ? await addEngagement({
            variables: {
              // reactionType is sent EXPLICITLY. Omitting it stores NULL — an
              // untyped like, indistinguishable from a pre-migration row.
              input: { postId, engagementType: 'LIKE', reactionType: reaction ?? 'HAPPY' },
            },
          })
        : await removeEngagement({ variables: { input: { postId, engagementType: 'LIKE' } } });
      const outcome = readMutationOutcome(result, (d) =>
        adding ? d?.addEngagement : d?.removeEngagement,
      );
      if (!outcome.ok) {
        rollback();
        toast.error(tRoot(refusalMessageKey(outcome.message, 'feed.errors')));
      }
    } catch (err) {
      rollback();
      console.error(`Failed to ${adding ? 'react to' : 'un-react'} post:`, err);
      toast.error(tRoot('feed.errors.failed'));
    }
  };

  const handleLike = async (postId: string, liked: boolean) => {
    updatePostCounts(postId, { likes: liked ? 1 : -1, hasLiked: liked });
    try {
      if (liked) {
        await addEngagement({
          // A bare like IS Happy. Omitting reactionType stores NULL — an
          // untyped row indistinguishable from a pre-migration like, which
          // both loses the information and keeps manufacturing legacy-shaped
          // data the reaction cluster then has to guess about.
          variables: { input: { postId, engagementType: 'LIKE', reactionType: 'HAPPY' } },
        });
      } else {
        await removeEngagement({ variables: { input: { postId, engagementType: 'LIKE' } } });
      }
    } catch (err) {
      updatePostCounts(postId, { likes: liked ? -1 : 1, hasLiked: !liked });
      console.error(`Failed to ${liked ? 'like' : 'unlike'} post:`, err);
      toast.error(`Failed to ${liked ? 'like' : 'unlike'} post`);
    }
  };

  const handleSave = async (postId: string, saved: boolean) => {
    updatePostCounts(postId, { saves: saved ? 1 : -1, hasSaved: saved });
    try {
      if (saved) {
        await addEngagement({ variables: { input: { postId, engagementType: 'SAVE' } } });
      } else {
        await removeEngagement({ variables: { input: { postId, engagementType: 'SAVE' } } });
      }
    } catch (err) {
      updatePostCounts(postId, { saves: saved ? -1 : 1, hasSaved: !saved });
      console.error(`Failed to ${saved ? 'save' : 'unsave'} post:`, err);
      toast.error(`Failed to ${saved ? 'save' : 'unsave'} post`);
    }
  };

  const handleShare = async (postId: string) => {
    updatePostCounts(postId, { shares: 1, hasShared: true });
    try {
      await addEngagement({ variables: { input: { postId, engagementType: 'SHARE' } } });
    } catch (err) {
      updatePostCounts(postId, { shares: -1, hasShared: false });
      console.error('Failed to share post:', err);
      toast.error('Failed to share post');
    }
  };

  const handleSendComment = async (
    postId: string,
    content: string,
    parentId?: string,
    mentions?: MentionInputItem[]
  ) => {
    if (!content.trim()) return;
    updatePostCounts(postId, { comments: 1 });
    try {
      await createComment({
        variables: {
          input: {
            postId,
            text: content,
            idempotencyKey: crypto.randomUUID(),
            ...(parentId ? { parentId } : {}),
            ...(mentions?.length ? { mentions } : {}),
          },
        },
      });
      toast.success('Comment posted!');
    } catch (err) {
      updatePostCounts(postId, { comments: -1 });
      console.error('Failed to post comment:', err);
      toast.error('Failed to post comment');
      throw err;
    }
  };

  const community = detailsData?.getCommunity;
  const posts = localPosts;

  const status = community?.membershipStatus;
  const joinPolicy = community?.joinPolicy ?? 'OPEN';
  const isMemberFromCheck = membershipData?.checkCommunityMembership?.isMember === true;
  const isActive = isMemberStatus(status) || isMemberFromCheck;
  const isPending = status === PENDING || status === 'PENDING_PAYMENT';
  const isSuspended = status === SUSPENDED;
  const isInviteOnly = joinPolicy === 'INVITE_ONLY';
  const canShowJoin = !isActive && !isPending && !isSuspended && joinPolicy === 'OPEN';
  const canShowRequestToJoin = !isActive && !isPending && !isSuspended && joinPolicy === 'REQUEST';
  const canLeave = isActive;
  const canCancelRequest = isPending;

  const isPaidEntity =
    community?.paymentType === 'ONE_TIME' || community?.paymentType === 'SUBSCRIPTION';

  const callRequestMembership = async (period?: SubscriptionPeriod) => {
    const result = await requestMembershipMutation({
      variables: {
        input: {
          entityId: communityId,
          entityType: 'COMMUNITY',
          ...(period ? { subscriptionPeriod: period.toUpperCase() } : {}),
        },
      },
    });
    const payload = (result as { data?: { requestMembership?: {
      id?: string;
      status?: string;
      message?: string;
      requiresPayment?: boolean;
      clientSecret?: string;
    } } })?.data?.requestMembership;
    if (!payload) throw new Error('Request failed');
    return payload;
  };

  const handleDirectJoin = async () => {
    try {
      const payload = await callRequestMembership();
      if (payload.status === ACTIVE || payload.status === MEMBER) {
        toast.success(t('toasts.youAreNowMember', { name: community?.name ?? '' }));
      } else if (payload.status === PENDING) {
        toast.success(t('toasts.requestSubmitted'));
      } else if (payload.message) {
        toast.info(payload.message);
      }
    } catch (e) {
      if (isInviteOnly) {
        toast.error(t('toasts.inviteOnly'));
      } else {
        toast.error(e instanceof Error ? e.message : 'Request failed');
      }
    }
  };

  const handleJoinClick = () => {
    if (isPaidEntity) {
      setPaymentModalOpen(true);
      return;
    }
    setJoinModalOpen(true);
  };

  const handleJoinConfirm = async () => {
    await handleDirectJoin();
    setJoinModalOpen(false);
  };

  const handlePaymentModalRequest = async (args: {
    entityId: string;
    entityKind: 'community' | 'association';
    period?: SubscriptionPeriod;
  }): Promise<RequestMembershipResult> => {
    const payload = await callRequestMembership(args.period);
    const status =
      payload.status === 'PENDING_PAYMENT'
        ? 'PENDING_PAYMENT'
        : payload.status === PENDING
          ? 'PENDING'
          : 'ACTIVE';
    return {
      membershipId: payload.id ?? args.entityId,
      status,
      requiresPayment: Boolean(payload.requiresPayment),
      ...(payload.clientSecret ? { clientSecret: payload.clientSecret } : {}),
      ...(payload.message ? { message: payload.message } : {}),
    };
  };

  const handlePaymentSuccess = (_membershipId: string) => {
    toast.success(t('toasts.youAreNowMember', { name: community?.name ?? '' }));
    // The membership only becomes ACTIVE after payment; re-read so a locked
    // preview flips to the full page.
    void refetchDetails();
  };

  const handlePaymentClose = () => setPaymentModalOpen(false);

  const handleLeaveClick = () => setLeaveModalOpen(true);

  const handleLeaveConfirm = async () => {
    try {
      const result = await leaveCommunity({ variables: { communityId } });
      const outcome = readMutationOutcome(result, d => d.leaveCommunity);
      if (!outcome.ok) {
        const key = refusalMessageKey(outcome.message, 'community.errors');
        toast.error(tRoot(key));
        return;
      }
      setLeaveModalOpen(false);
      toast.success(t('toasts.leftCommunity', { name: community?.name ?? '' }));
      router.push('/community');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to leave');
    }
  };

  const handleCancelRequest = async () => {
    try {
      const result = await cancelJoinRequest({
        variables: {
          input: { entityId: communityId, entityType: 'COMMUNITY' },
        },
      });
      const outcome = readMutationOutcome(result, d => d.leaveCommunity);
      if (!outcome.ok) {
        const key = refusalMessageKey(outcome.message, 'community.errors');
        toast.error(tRoot(key));
        return;
      }
      toast.success(t('toasts.requestCancelled'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to cancel request');
    }
  };

  if (detailsLoading) {
    return <PageLoader />;
  }

  if (!community && authHydrated && !isAuthenticated) {
    return <SignInToViewCommunity kind="community" />;
  }

  if (!community) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <div className="bg-surface-default border border-border-disabled shadow-md rounded-lg p-6 text-center max-w-md w-full">
          <div className="mx-auto w-24 h-24 mb-4">
            <Image
              src="/GLOBE.png"
              alt="Not found"
              width={96}
              height={96}
              className="rounded-full object-cover"
            />
          </div>
          <h2 className="text-2xl font-semibold mb-2">{t('notfound.title')}</h2>
          <p className="text-sm text-text-primary mb-6">{t('notfound.description')}</p>
          <div className="flex justify-center gap-3">
            <Link href="/community" prefetch={false}>
              <ButtonType1>{t('notfound.browse')}</ButtonType1>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const actionLoading = joinLoading || leaveLoading || cancelLoading;
  // A locked preview is offered 'request to join' for every non-paid policy
  // (APPROVAL / PRIVATE), whatever spelling the policy arrives in.
  const requestFlow = canShowRequestToJoin || (community.isContentLocked === true && !isPaidEntity);
  const displayMemberCount = community.memberCount ?? 0;

  const accessProfile: AccessProfile | undefined =
    community.visibility
      ? {
          visibility: (community.visibility as Visibility) ?? 'PUBLIC',
          joinPolicy: toJoinPolicy(community.joinPolicy),
          paymentType: (community.paymentType ?? 'NONE') as PaymentType,
          price:
            community.paymentType && community.paymentType !== 'NONE' && community.priceAmount
              ? {
                  amountInCents: community.priceAmount,
                  currency: community.priceCurrency ?? 'GHS',
                }
              : undefined,
        }
      : undefined;

  const paymentEntity: MembershipEntity | null = community
    ? {
        kind: 'community',
        id: community.id,
        name: community.name,
        access: {
          visibility: (community.visibility === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC'),
          joinPolicy: 'PAID',
          paymentType: (community.paymentType ?? 'NONE') as PaymentType,
          ...(community.priceAmount != null && community.priceCurrency
            ? {
                price: {
                  amountInCents: Math.round(Number(community.priceAmount)),
                  currency: community.priceCurrency,
                },
              }
            : {}),
        },
      }
    : null;

  const renderJoinModalContent = () => {
    if (!community) return null;
    const memberCount = community.memberCount ?? 0;
    return (
      <div className="flex flex-col gap-3">
        {/* Avatar + name + members row */}
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={toCdnUrl(community.avatarUrl) || '/GLOBE.png'}
            alt={community.name}
            width={48}
            height={48}
            className="w-12 h-12 rounded-full object-cover border border-border-subtle flex-shrink-0"
          />
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1.5">
              <p className="min-w-0 truncate font-semibold text-text-primary">{community.name}</p>
              {community.isVerified && <VerifiedBadge iconOnly />}
            </div>
            <p className="text-xs text-text-secondary truncate">
              {memberCount === 1
                ? tJoinModal('membersOne')
                : tJoinModal('membersOther', { count: memberCount })}
            </p>
          </div>
        </div>

        {/* Badges row */}
        {accessProfile && (
          <div className="flex flex-wrap items-center gap-1">
            <AccessBadges access={accessProfile} size="card" />
            {canShowRequestToJoin && (
              <span className="inline-flex items-center text-[0.6875rem] px-2 py-0.5 rounded-full bg-surface-warning text-text-on-warning border border-transparent">
                {tJoinModal('approvalRequired')}
              </span>
            )}
          </div>
        )}

        {/* Description */}
        {community.description && (
          <p className="text-sm text-text-secondary line-clamp-2">{community.description}</p>
        )}
      </div>
    );
  };

  // Membership modals are identical for both the default and embassy views.
  const membershipModals = (
    <>
      <ConfirmationModal
        open={joinModalOpen}
        onCancel={() => setJoinModalOpen(false)}
        onConfirm={handleJoinConfirm}
        title={requestFlow ? tRoot('lockedCommunity.requestTitleCommunity') : tJoinModal('communityTitle')}
        description=""
        confirmText={requestFlow ? t('actions.requestToJoin') : tActions('join')}
        isLoading={joinLoading}
      >
        {renderJoinModalContent()}
      </ConfirmationModal>

      <ConfirmationModal
        open={leaveModalOpen}
        onCancel={() => setLeaveModalOpen(false)}
        onConfirm={handleLeaveConfirm}
        title={t('leaveCommunityTitle')}
        description={t('leaveCommunityConfirm')}
        confirmText={t('actions.leave')}
        confirmVariant="destructive"
        isLoading={leaveLoading}
      />

      {paymentEntity && (
        <MembershipPaymentModal
          open={paymentModalOpen}
          onClose={handlePaymentClose}
          entity={paymentEntity}
          requestMembership={handlePaymentModalRequest}
          onSuccess={handlePaymentSuccess}
        />
      )}
    </>
  );

  // Gated community, viewer not an active member: identity + one join action
  // and NOTHING else. Returned before the tabbed view so neither its tabs nor
  // a `?tab=` / `?settings=1` deep link can mount (and fetch) any content.
  if (community.isContentLocked === true) {
    return (
      <>
        <LockedCommunityPreview
          kind="community"
          name={community.name}
          description={community.description}
          avatarUrl={community.avatarUrl}
          bannerUrl={community.bannerUrl}
          memberCount={community.memberCount}
          visibility={community.visibility}
          joinPolicy={community.joinPolicy}
          paymentType={community.paymentType}
          priceAmount={community.priceAmount}
          priceCurrency={community.priceCurrency}
          membershipStatus={community.membershipStatus}
          communityType={community.communityType}
          onJoinClick={handleJoinClick}
          onCancelRequest={handleCancelRequest}
          joinLoading={joinLoading}
          cancelLoading={cancelLoading}
        />
        {membershipModals}
      </>
    );
  }

  // Every community now renders the rich tabbed view. The variant ('embassy' |
  // 'general') only swaps copy/branding; the OLD default UI below is unreachable
  // but kept in place for reference.
  const variant = resolveCommunityView(community.communityType);
  {
    return (
      <>
        <EmbassyCommunityView
          variant={variant}
          community={community}
          posts={posts}
          feedLoading={feedLoading}
          displayMemberCount={displayMemberCount}
          isActive={isActive}
          isPending={isPending}
          isSuspended={isSuspended}
          isInviteOnly={isInviteOnly}
          canShowJoin={canShowJoin}
          canShowRequestToJoin={canShowRequestToJoin}
          canLeave={canLeave}
          canCancelRequest={canCancelRequest}
          actionLoading={actionLoading}
          joinLoading={joinLoading}
          onJoinClick={handleJoinClick}
          onLeaveClick={handleLeaveClick}
          onCancelRequest={handleCancelRequest}
          onLike={handleLike}
          onReact={handleReact}
          onSave={handleSave}
          onShare={handleShare}
          onSendComment={handleSendComment}
          onDeletePost={(id) => setLocalPosts((prev) => prev.filter((p) => p.id !== id))}
        />
        {membershipModals}
      </>
    );
  }

}
