/**
 * Pure helpers for the category list tree (area → sector → skill) served by
 * `profileTaxonomy`. No React, no GraphQL: the hook in `services/gql/taxonomy.ts`
 * builds the index once per fetched result and the pickers read from it.
 */

export interface TaxonomyNames {
  en: string;
  de?: string | null;
  fr?: string | null;
  it?: string | null;
  nl?: string | null;
}
export interface TaxonomySkill {
  code: string;
  names: TaxonomyNames;
}
export interface TaxonomySector {
  code: string;
  names: TaxonomyNames;
  interest?: boolean;
  skills: TaxonomySkill[];
}
export interface TaxonomyArea {
  code: string;
  names: TaxonomyNames;
  interest?: boolean;
  sectors: TaxonomySector[];
}
export interface TaxonomyChip {
  code: string;
  areaCode: string;
  names: TaxonomyNames;
}

export interface TaxonomyIndex {
  areas: TaxonomyArea[];
  interestChips: TaxonomyChip[];
  areaNames: ReadonlyMap<string, TaxonomyNames>;
  sectorNames: ReadonlyMap<string, TaxonomyNames>;
  skillNames: ReadonlyMap<string, TaxonomyNames>;
  /** sector code → area code */
  sectorArea: ReadonlyMap<string, string>;
  /** skill code → sector code (a skill code is unique platform-wide) */
  skillSector: ReadonlyMap<string, string>;
}

export function buildTaxonomyIndex(areas: readonly TaxonomyArea[], interestChips: readonly TaxonomyChip[]): TaxonomyIndex {
  const areaNames = new Map<string, TaxonomyNames>();
  const sectorNames = new Map<string, TaxonomyNames>();
  const skillNames = new Map<string, TaxonomyNames>();
  const sectorArea = new Map<string, string>();
  const skillSector = new Map<string, string>();
  for (const area of areas) {
    areaNames.set(area.code, area.names);
    for (const sector of area.sectors ?? []) {
      sectorNames.set(sector.code, sector.names);
      sectorArea.set(sector.code, area.code);
      for (const skill of sector.skills ?? []) {
        if (!skillNames.has(skill.code)) {
          skillNames.set(skill.code, skill.names);
          skillSector.set(skill.code, sector.code);
        }
      }
    }
  }
  return { areas: [...areas], interestChips: [...interestChips], areaNames, sectorNames, skillNames, sectorArea, skillSector };
}

/** The name in `locale`, or '' when the backend has none for it (never the English fallback: callers decide). */
export function localName(names: TaxonomyNames | null | undefined, locale: string): string {
  if (!names) return '';
  const v = (names as unknown as Record<string, string | null | undefined>)[locale];
  return typeof v === 'string' ? v.trim() : '';
}

const LOCALES = ['en', 'de', 'fr', 'it', 'nl'] as const;

/** Lower-case, accent-free form used for matching, so "ecole" finds "École" and "strasse" finds "Straße". */
export function normaliseForSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/ß/g, 'ss');
}

/** One of an entry's names in another language, ready to match. */
export interface OtherName {
  norm: string;
  /** The name as written, shown when it is why a result matched. */
  text: string;
}

export interface SearchEntry {
  code: string;
  label: string;
  norm: string;
  /** sector code (skills) or area code (sectors): what the result is listed under. */
  parentCode: string;
  areaCode: string;
  /** The entry's names in the other languages (deduped, without the label's own form). Absent for flat entries. */
  others?: readonly OtherName[];
  /** Set on a RESULT found through another language's name: that name as written. */
  matchedName?: string;
}

/** Other-language names of one entry, normalised, deduped and without the label's own form. */
function otherNamesOf(names: TaxonomyNames | null | undefined, labelNorm: string): OtherName[] {
  if (!names) return [];
  const seen = new Set<string>([labelNorm]);
  const out: OtherName[] = [];
  for (const loc of LOCALES) {
    const text = localName(names, loc);
    if (!text) continue;
    const norm = normaliseForSearch(text);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push({ norm, text });
  }
  return out;
}

function makeEntry(code: string, names: TaxonomyNames | undefined, labelOf: (code: string) => string, parentCode: string, areaCode: string): SearchEntry {
  const label = labelOf(code);
  const norm = normaliseForSearch(label);
  return { code, label, norm, parentCode, areaCode, others: otherNamesOf(names, norm) };
}

/**
 * Builds the searchable list once (callers memoise it); filtering it per keystroke is then a plain
 * scan of at most ~3,000 strings (a name per language per entry).
 */
export function buildSearchEntries(
  kind: 'sector' | 'skill',
  index: TaxonomyIndex,
  labelOf: (code: string) => string,
  locale: string,
): SearchEntry[] {
  const out: SearchEntry[] = [];
  for (const area of index.areas) {
    for (const sector of area.sectors ?? []) {
      if (kind === 'sector') {
        out.push(makeEntry(sector.code, index.sectorNames.get(sector.code) ?? sector.names, labelOf, area.code, area.code));
      } else {
        for (const skill of sector.skills ?? []) {
          out.push(makeEntry(skill.code, index.skillNames.get(skill.code) ?? skill.names, labelOf, sector.code, area.code));
        }
      }
    }
  }
  return out.sort((a, b) => a.label.localeCompare(b.label, locale, { sensitivity: 'base' }));
}

/** Searchable list from flat codes (an older gateway that serves no tree): label only, no other names. */
export function buildFlatEntries(codes: readonly string[], labelOf: (code: string) => string, locale: string): SearchEntry[] {
  return codes
    .map((code) => {
      const label = labelOf(code);
      return { code, label, norm: normaliseForSearch(label), parentCode: '', areaCode: '' };
    })
    .sort((a, b) => a.label.localeCompare(b.label, locale, { sensitivity: 'base' }));
}

/**
 * Entries whose label contains every word of `query`, or whose SINGLE other-language name does
 * (words are never mixed across languages). Order: label starts-with, label contains, other-name
 * starts-with, other-name contains. A result found through another name carries it as `matchedName`.
 * Empty query → [].
 */
export function searchEntries(entries: readonly SearchEntry[], query: string, limit = 50): SearchEntry[] {
  const words = normaliseForSearch(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const first = words[0];
  const tiers: SearchEntry[][] = [[], [], [], []];
  for (const e of entries) {
    if (words.every((w) => e.norm.includes(w))) {
      tiers[e.norm.startsWith(first) ? 0 : 1].push(e);
      if (tiers[0].length >= limit) break; // the top rank is full: nothing can outrank it
      continue;
    }
    if (!e.others) continue;
    let hit: OtherName | undefined;
    let hitStarts = false;
    for (const o of e.others) {
      if (!words.every((w) => o.norm.includes(w))) continue;
      const starts = o.norm.startsWith(first);
      if (!hit || (starts && !hitStarts)) {
        hit = o;
        hitStarts = starts;
      }
      if (hitStarts) break;
    }
    if (hit) tiers[hitStarts ? 2 : 3].push({ ...e, matchedName: hit.text });
  }
  return tiers.flat().slice(0, limit);
}
