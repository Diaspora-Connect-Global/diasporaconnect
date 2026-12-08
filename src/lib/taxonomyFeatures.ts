/**
 * Release switches for the category-list features (same pattern as
 * `networkingFeatures.ts`). While a flag is `false` the matching UI is absent
 * and its operation is NEVER sent: production must not call a mutation the
 * gateway does not have. Flip a flag only after the gateway operation is
 * deployed.
 */

/**
 * "Other / Suggest a skill" in the skills picker (gateway:
 * `suggestTaxonomySkill(sectorCode, text)`). LIVE: the gateway operation was
 * merged (backend PR #93) and is being deployed, so the form is on.
 */
export const TAXONOMY_SUGGEST_SKILL_ENABLED = true;

export const TAXONOMY_FEATURES = {
  suggestSkill: TAXONOMY_SUGGEST_SKILL_ENABLED,
} as const;
