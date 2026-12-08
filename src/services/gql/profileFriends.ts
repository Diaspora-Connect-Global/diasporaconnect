import { gql } from '@apollo/client';

/**
 * Someone's friends list (profile → Friends tab). Who may see it is decided by
 * the backend (user-service `ListUserFriends`): the person, and their friends
 * unless they hide it; never strangers or anyone in a block with them. A
 * refusal comes back as `access`, not as an error.
 *
 * Read with `fetchPolicy: 'no-cache'`: these are other people's names and
 * pictures, and the Apollo cache is persisted to localStorage.
 *
 * Mirrored in the gateway's schema spec
 * (backend services/api-gateway/src/user/profile-friends.resolver.spec.ts) — keep in sync.
 */
export const PROFILE_FRIENDS = gql`
  query ProfileFriends($userId: String!, $limit: Int, $cursor: String) {
    profileFriends(userId: $userId, limit: $limit, cursor: $cursor) {
      access
      nextCursor
      total
      mutualCount
      items {
        userId
        firstName
        lastName
        username
        avatarUrl
        viewerStatus
        isMutual
        connectionId
      }
    }
  }
`;

export type ProfileFriendsAccess = 'ALLOWED' | 'HIDDEN' | 'PRIVATE' | 'NOT_FOUND';
export type ProfileFriendViewerStatus = 'connected' | 'pending_sent' | 'pending_received' | 'none';

export interface ProfileFriend {
  userId: string;
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
  avatarUrl?: string | null;
  viewerStatus: ProfileFriendViewerStatus | string;
  isMutual: boolean;
  connectionId?: string | null;
}

export interface ProfileFriendsPage {
  access: ProfileFriendsAccess | string;
  nextCursor?: string | null;
  /** First page only. */
  total?: number | null;
  /** First page only. */
  mutualCount?: number | null;
  items: ProfileFriend[];
}

export interface ProfileFriendsData {
  profileFriends?: ProfileFriendsPage | null;
}

export interface ProfileFriendsVars {
  userId: string;
  limit?: number;
  cursor?: string | null;
}
