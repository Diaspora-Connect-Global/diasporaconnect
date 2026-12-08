import { gql } from '@apollo/client';

/**
 * Member-list documents for the Members tab. They select ONLY what a member
 * card shows (name, avatar, headline, staff role). `email` exists on the
 * gateway type but is deliberately never requested, and nothing here asks for
 * a phone number.
 *
 * Authorization is server-side: both resolvers run the community content gate
 * (`assertCanView`), which locks gated communities to their active members.
 */
export const COMMUNITY_MEMBERS_TAB = gql`
  query CommunityMembersTab($communityId: ID!, $limit: Int, $offset: Int) {
    listCommunityMembers(communityId: $communityId, limit: $limit, offset: $offset) {
      members {
        userId
        role
        displayName
        avatarUrl
        headline
      }
      total
      hasMore
    }
  }
`;

export const ASSOCIATION_MEMBERS_TAB = gql`
  query AssociationMembersTab($associationId: ID!, $page: Int, $limit: Int) {
    getAssociationMembers(associationId: $associationId, page: $page, limit: $limit) {
      members {
        userId
        role
        displayName
        avatarUrl
        headline
      }
      total
      hasMore
    }
  }
`;

export interface MemberCardRow {
  userId: string;
  role: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  headline?: string | null;
}

export interface MembersPage {
  members: MemberCardRow[];
  total: number;
  hasMore?: boolean;
}
