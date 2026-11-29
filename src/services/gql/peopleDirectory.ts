import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';

/**
 * People directory (`/people`): name search + country / sector / skill
 * filters, and the cards' sector + top skills. Its own document so the shared
 * SEARCH_USERS (global search, pickers) is left exactly as it was.
 *
 * Validated against the gateway's built schema in
 * backend services/api-gateway/src/user/people-directory.schema.spec.ts —
 * keep the two in sync.
 */
export const PEOPLE_DIRECTORY_SEARCH = gql`
  query PeopleDirectorySearch($input: SearchUsersInput!) {
    searchUsers(input: $input) {
      success
      message
      total
      hasMore
      profiles {
        userId
        username
        firstName
        lastName
        avatarUrl
        headline
        sector
        residenceCountry
        countryOfOrigin
        connectionStatus
        connectionId
        topSkills
        skillCount
      }
    }
  }
`;

/** The sector / skill codes (user-service is their one source). */
export const PROFILE_TAXONOMY = gql`
  query ProfileTaxonomy {
    profileTaxonomy {
      sectors
      skills
    }
  }
`;

const NONE: string[] = [];

type ProfileTaxonomyData = { profileTaxonomy?: { sectors?: string[] | null; skills?: string[] | null } | null };

/** Sector and skill codes for pickers and filters. Static data: cache-first. */
export function useProfileTaxonomy(options: { skip?: boolean } = {}) {
  const { data, loading, error, refetch } = useQuery<ProfileTaxonomyData>(PROFILE_TAXONOMY, {
    fetchPolicy: 'cache-first',
    skip: options.skip,
    context: { silentErrors: true },
  });
  return {
    sectors: data?.profileTaxonomy?.sectors ?? NONE,
    skills: data?.profileTaxonomy?.skills ?? NONE,
    loading: loading && !data,
    error,
    refetch,
  };
}
