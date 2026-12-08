/**
 * "Suggest a skill": input limits and the mapping from what the gateway answers to what the person
 * is told. Pure (no React, no Apollo imports) so it can be unit-tested.
 *
 * Messages are chosen BY ERROR CODE and translated in `messages/*.json`
 * (`taxonomyPicker.suggest*`); the server's English text is never shown.
 */

export const SUGGESTION_MIN = 2;
export const SUGGESTION_MAX = 80;

export type SuggestOutcome =
  | 'sent'
  | 'invalid'
  | 'sectorUnknown'
  | 'rateLimited'
  | 'rateLimitUnavailable'
  | 'unavailable'
  | 'failed';

/** Translation key (under `taxonomyPicker`) for each failed outcome. */
export const SUGGEST_ERROR_MESSAGE_KEY: Record<Exclude<SuggestOutcome, 'sent'>, string> = {
  invalid: 'suggestInvalid',
  sectorUnknown: 'suggestSectorUnknown',
  rateLimited: 'suggestRateLimited',
  rateLimitUnavailable: 'suggestRateLimitUnavailable',
  unavailable: 'suggestUnavailable',
  failed: 'suggestFailed',
};

const CODE_TO_OUTCOME: Record<string, Exclude<SuggestOutcome, 'sent' | 'failed'>> = {
  TAXONOMY_SUGGESTION_INVALID: 'invalid',
  TAXONOMY_SECTOR_UNKNOWN: 'sectorUnknown',
  RATE_LIMITED: 'rateLimited',
  RATE_LIMIT_UNAVAILABLE: 'rateLimitUnavailable',
  TAXONOMY_UNAVAILABLE: 'unavailable',
};

type WithCodes = {
  errors?: ReadonlyArray<{ extensions?: { code?: unknown } }>;
  graphQLErrors?: ReadonlyArray<{ extensions?: { code?: unknown } }>;
  cause?: unknown;
};

/** `extensions.code` of the first GraphQL error, whichever shape this Apollo version gives it. */
export function suggestionErrorCode(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const e = err as WithCodes;
  for (const item of e.errors ?? e.graphQLErrors ?? []) {
    const code = item?.extensions?.code;
    if (typeof code === 'string') return code;
  }
  return e.cause ? suggestionErrorCode(e.cause) : '';
}

/** Outcome for a thrown or returned error. Unknown codes and network errors are `failed`. */
export function outcomeFromError(err: unknown): Exclude<SuggestOutcome, 'sent'> {
  return CODE_TO_OUTCOME[suggestionErrorCode(err)] ?? 'failed';
}

/**
 * Outcome for a mutation RESULT. Apollo runs with `errorPolicy: 'all'`, so a refused mutation
 * RESOLVES (with `error` / `errors` and no data) instead of throwing. "Sent" therefore needs
 * `data.suggestTaxonomySkill === true` AND no errors; anything else is a failure.
 */
export function outcomeFromResult(result: unknown): SuggestOutcome {
  const r = result as { data?: { suggestTaxonomySkill?: unknown } | null; error?: unknown; errors?: unknown[] } | null | undefined;
  if (r?.error) return outcomeFromError(r.error);
  if (r?.errors?.length) return outcomeFromError({ errors: r.errors });
  return r?.data?.suggestTaxonomySkill === true ? 'sent' : 'failed';
}

/** A note is valid when its trimmed length is 2..80. The server stays the authority. */
export function isValidSuggestion(text: string): boolean {
  const n = text.trim().length;
  return n >= SUGGESTION_MIN && n <= SUGGESTION_MAX;
}

/** The server refused a skill picked under a sector it is not listed in (`addSkills` / `addSkill`). */
export const SKILL_SECTOR_INVALID_CODE = 'TAXONOMY_SKILL_SECTOR_INVALID';

/** True for a thrown or returned (errorPolicy 'all') error that carries `TAXONOMY_SKILL_SECTOR_INVALID`. */
export function isSkillSectorInvalid(err: unknown): boolean {
  return suggestionErrorCode(err) === SKILL_SECTOR_INVALID_CODE;
}
