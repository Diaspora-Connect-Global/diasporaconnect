/**
 * Server-side skill search: thresholds and the mapping from `searchTaxonomySkills` hits to the
 * rows the combobox shows. Pure (no React, no Apollo) so it can be unit-tested.
 */
import { normaliseForSearch, type SearchEntry, type TaxonomyIndex } from './taxonomyTree';

/** Nothing is sent under 2 characters (the server answers [] anyway). */
export const SERVER_SEARCH_MIN_CHARS = 2;
/** Wait this long after the last keystroke before asking the server. */
export const SERVER_SEARCH_DEBOUNCE_MS = 250;
/** Hits asked for (the server allows 1..50). */
export const SERVER_SEARCH_LIMIT = 20;

/** One hit of `searchTaxonomySkills`: ONE skill in ONE sector it can be picked under. */
export interface TaxonomySkillHit {
  skillCode: string;
  sectorCode: string;
  home: boolean;
  label: string;
  matchedName?: string | null;
}

/** A hit as a combobox row: the code is the SKILL, `parentCode` the sector it would be picked under. */
export function hitsToEntries(hits: readonly TaxonomySkillHit[] | null | undefined, index: TaxonomyIndex): SearchEntry[] {
  const out: SearchEntry[] = [];
  const seen = new Set<string>();
  for (const h of hits ?? []) {
    if (!h?.skillCode || !h.sectorCode) continue;
    const key = `${h.skillCode}|${h.sectorCode}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const label = (h.label ?? '').trim() || h.skillCode;
    const matched = h.matchedName?.trim();
    out.push({
      code: h.skillCode,
      label,
      norm: normaliseForSearch(label),
      parentCode: h.sectorCode,
      areaCode: index.sectorArea.get(h.sectorCode) ?? '',
      ...(matched ? { matchedName: matched } : {}),
    });
  }
  return out;
}

/**
 * Each skill once, in the rank order of its first hit, under its HOME sector when it was found there
 * (else under the first sector found). For filters that only need the skill.
 */
export function onePerSkill(hits: readonly TaxonomySkillHit[] | null | undefined): TaxonomySkillHit[] {
  const order: string[] = [];
  const pick = new Map<string, TaxonomySkillHit>();
  for (const h of hits ?? []) {
    if (!h?.skillCode) continue;
    const have = pick.get(h.skillCode);
    if (!have) {
      order.push(h.skillCode);
      pick.set(h.skillCode, h);
    } else if (h.home && !have.home) {
      pick.set(h.skillCode, h);
    }
  }
  return order.map((c) => pick.get(c)!);
}
