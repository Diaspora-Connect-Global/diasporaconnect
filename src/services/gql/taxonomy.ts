import { gql } from '@apollo/client';
import { useMutation, useQuery } from '@apollo/client/react';
import { useMemo } from 'react';
import { outcomeFromError, outcomeFromResult, type SuggestOutcome } from '@/lib/taxonomySuggest';
import { buildTaxonomyIndex, type TaxonomyArea, type TaxonomyChip, type TaxonomyIndex } from '@/lib/taxonomyTree';

/**
 * The category list (area → sector → skill) and its one user mutation.
 * Every taxonomy GraphQL document of the web app lives HERE, so they can be
 * reconciled against the backend contract in one place
 * (backend docs/taxonomy + the draft contract `taxonomy-contract.graphql`).
 *
 * The people-directory search keeps its own document (`peopleDirectory.ts`);
 * its `area` filter is a field of `SearchUsersInput`.
 */

/**
 * Part A (read path). The flat `sectors` / `skills` lists stay for the pickers
 * that only need codes. Sensitive skills and disabled interest chips are never
 * served, so nothing is hidden client-side.
 */
export const PROFILE_TAXONOMY = gql`
  query ProfileTaxonomy {
    profileTaxonomy {
      sectors
      skills
      version
      areas {
        code
        interest
        names {
          en
          de
          fr
          it
          nl
        }
        sectors {
          code
          interest
          names {
            en
            de
            fr
            it
            nl
          }
          skills {
            code
            names {
              en
              de
              fr
              it
              nl
            }
          }
        }
      }
      interestChips {
        code
        areaCode
        names {
          en
          de
          fr
          it
          nl
        }
      }
    }
  }
`;

/**
 * Part B (NOT built yet; the UI is behind `TAXONOMY_FEATURES.suggestSkill`).
 * text: 2..80 characters, trimmed. Answers true on success.
 */
export const SUGGEST_TAXONOMY_SKILL = gql`
  mutation SuggestTaxonomySkill($sectorCode: String!, $text: String!) {
    suggestTaxonomySkill(sectorCode: $sectorCode, text: $text)
  }
`;

type ProfileTaxonomyData = {
  profileTaxonomy?: {
    sectors?: string[] | null;
    skills?: string[] | null;
    version?: number | null;
    areas?: TaxonomyArea[] | null;
    interestChips?: TaxonomyChip[] | null;
  } | null;
};

const NONE: string[] = [];
const EMPTY_INDEX: TaxonomyIndex = buildTaxonomyIndex([], []);

/**
 * The category list for pickers, filters and labels. Static data, so it is
 * fetched once (cache-first) and every caller shares that one cached result.
 * The flat lists and the tree-derived indexes are memoised on the result.
 */
export function useProfileTaxonomy(options: { skip?: boolean } = {}) {
  const { data, loading, error, refetch } = useQuery<ProfileTaxonomyData>(PROFILE_TAXONOMY, {
    fetchPolicy: 'cache-first',
    skip: options.skip,
    context: { silentErrors: true },
  });
  const taxonomy = data?.profileTaxonomy;
  const index = useMemo(
    () => (taxonomy ? buildTaxonomyIndex(taxonomy.areas ?? [], taxonomy.interestChips ?? []) : EMPTY_INDEX),
    [taxonomy],
  );
  return {
    sectors: taxonomy?.sectors ?? NONE,
    skills: taxonomy?.skills ?? NONE,
    version: taxonomy?.version ?? 0,
    /** Tree + lookup maps derived from `profileTaxonomy.areas` (empty from an older gateway). */
    index,
    loading: loading && !data,
    error,
    refetch,
  };
}

/**
 * "Suggest a skill" (flagged, see `taxonomyFeatures.ts`). Resolves with an outcome: `'sent'` only
 * when the server answered `true` with no errors; a refusal (which Apollo may resolve rather than
 * throw) is mapped from its error code. Never rejects.
 */
export function useSuggestTaxonomySkill() {
  const [run, state] = useMutation<{ suggestTaxonomySkill?: boolean | null }>(SUGGEST_TAXONOMY_SKILL, {
    context: { silentErrors: true },
  });
  const suggest = async (sectorCode: string, text: string): Promise<SuggestOutcome> => {
    try {
      return outcomeFromResult(await run({ variables: { sectorCode, text } }));
    } catch (err) {
      return outcomeFromError(err);
    }
  };
  return { suggest, loading: state.loading };
}
