import { gql } from '@apollo/client';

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

// The category list (query + hook) lives in ./taxonomy; re-exported so existing imports keep working.
export { PROFILE_TAXONOMY, useProfileTaxonomy } from './taxonomy';
