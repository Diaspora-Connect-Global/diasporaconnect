import { gql } from '@apollo/client';

// Re-export types from the types folder for backward compatibility
export type {
  Skill,
  SkillInput,
  AddSkillsInput,
  RemoveSkillInput,
  ProficiencyLevel,
  GetUserSkillsResponse,
  AddSkillsResponse,
  RemoveSkillResponse,
} from './types';

// ============================================================================
// SKILLS QUERIES
// ============================================================================

/**
 * Get the current user's skills.
 * 
 * @example
 * ```typescript
 * const { data } = useQuery<GetUserSkillsResponse>(GET_MY_SKILLS);
 * 
 * if (data?.getUserSkills.success) {
 *   console.log(data.getUserSkills.skills);
 * }
 * ```
 */
export const GET_MY_SKILLS = gql`
  query GetMySkills {
    getUserSkills {
      success
      message
      skills {
        id
        userId
        skillName
        proficiencyLevel
        yearsOfExperience
        endorsements
        sectorCode
        createdAt
        updatedAt
      }
    }
  }
`;

/**
 * Get another user's skills by userId.
 * 
 * @example
 * ```typescript
 * const { data } = useQuery<GetUserSkillsResponse>(GET_USER_SKILLS, {
 *   variables: { userId: "0538ea6e-42a7-47d6-af92-8a3c34a88498" }
 * });
 * ```
 */
export const GET_USER_SKILLS = gql`
  query GetUserSkills($userId: String!) {
    getUserSkills(userId: $userId) {
      success
      message
      skills {
        id
        userId
        skillName
        proficiencyLevel
        yearsOfExperience
        endorsements
        sectorCode
        createdAt
        updatedAt
      }
    }
  }
`;

// ============================================================================
// SKILLS MUTATIONS
// ============================================================================

/**
 * Add multiple skills to the current user's profile.
 * 
 * @example
 * ```typescript
 * const [addSkills] = useMutation<AddSkillsResponse>(ADD_SKILLS);
 * 
 * await addSkills({
 *   variables: {
 *     input: {
 *       skills: [
 *         {
 *           skillName: "Docker",
 *           proficiencyLevel: "advanced",
 *           yearsOfExperience: 5,
 *           isPrimary: true
 *         },
 *         {
 *           skillName: "Kubernetes",
 *           proficiencyLevel: "intermediate",
 *           yearsOfExperience: 3,
 *           isPrimary: false
 *         }
 *       ]
 *     }
 *   }
 * });
 * ```
 */
export const ADD_SKILLS = gql`
  mutation AddSkills($input: AddSkillsInput!) {
    addSkills(input: $input) {
      success
      message
      skills {
        id
        userId
        skillName
        proficiencyLevel
        yearsOfExperience
        isPrimary
        sectorCode
      }
    }
  }
`;

/**
 * Remove a skill from the current user's profile.
 * 
 * @example
 * ```typescript
 * const [removeSkill] = useMutation<RemoveSkillResponse>(REMOVE_SKILL);
 * 
 * await removeSkill({
 *   variables: {
 *     input: { skillId: "a3ee124f-d0c5-4863-94a3-8d40ba0d7b0a" }
 *   }
 * });
 * ```
 */
export const REMOVE_SKILL = gql`
  mutation RemoveSkill($input: RemoveSkillInput!) {
    removeSkill(input: $input) {
      success
      message
    }
  }
`;