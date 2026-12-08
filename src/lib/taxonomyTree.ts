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
/**
 * `profileTaxonomy(locale)` serves a `label` (the person's language, English when untranslated) on
 * every node. `names` is only selected where it is needed: all five languages on sectors (the
 * cross-language sector search), none on skills (the server searches skill names in every language),
 * areas and interest chips. Both stay optional so older fixtures and an all-languages download still work.
 */
export interface TaxonomySkill {
  code: string;
  label?: string;
  /** True when this sector is the skill's HOME sector. A skill listed in several sectors appears under each. */
  home?: boolean;
  names?: TaxonomyNames;
}
export interface TaxonomySector {
  code: string;
  label?: string;
  names?: TaxonomyNames;
  interest?: boolean;
  skills: TaxonomySkill[];
}
export interface TaxonomyArea {
  code: string;
  label?: string;
  names?: TaxonomyNames;
  interest?: boolean;
  sectors: TaxonomySector[];
}
export interface TaxonomyChip {
  code: string;
  areaCode: string;
  label?: string;
  names?: TaxonomyNames;
}

export interface TaxonomyIndex {
  areas: TaxonomyArea[];
  interestChips: TaxonomyChip[];
  areaNames: ReadonlyMap<string, TaxonomyNames>;
  sectorNames: ReadonlyMap<string, TaxonomyNames>;
  skillNames: ReadonlyMap<string, TaxonomyNames>;
  /** sector code → area code */
  sectorArea: ReadonlyMap<string, string>;
  /** Server labels (`label`, in the language the list was downloaded in) by code. */
  areaLabels: ReadonlyMap<string, string>;
  sectorLabels: ReadonlyMap<string, string>;
  skillLabels: ReadonlyMap<string, string>;
  /** skill code → HOME sector code (a skill code is unique platform-wide) */
  skillSector: ReadonlyMap<string, string>;
  /** skill code → EVERY sector the skill is listed in (home first) */
  skillSectors: ReadonlyMap<string, readonly string[]>;
}

export function buildTaxonomyIndex(areas: readonly TaxonomyArea[], interestChips: readonly TaxonomyChip[]): TaxonomyIndex {
  const areaNames = new Map<string, TaxonomyNames>();
  const sectorNames = new Map<string, TaxonomyNames>();
  const skillNames = new Map<string, TaxonomyNames>();
  const areaLabels = new Map<string, string>();
  const sectorLabels = new Map<string, string>();
  const skillLabels = new Map<string, string>();
  const sectorArea = new Map<string, string>();
  const skillSector = new Map<string, string>();
  const skillSectors = new Map<string, string[]>();
  const homeSeen = new Set<string>();
  for (const area of areas) {
    if (area.names) areaNames.set(area.code, area.names);
    if (area.label) areaLabels.set(area.code, area.label);
    for (const sector of area.sectors ?? []) {
      if (sector.names) sectorNames.set(sector.code, sector.names);
      if (sector.label) sectorLabels.set(sector.code, sector.label);
      sectorArea.set(sector.code, area.code);
      for (const skill of sector.skills ?? []) {
        if (skill.names && !skillNames.has(skill.code)) skillNames.set(skill.code, skill.names);
        if (skill.label && !skillLabels.has(skill.code)) skillLabels.set(skill.code, skill.label);
        const all = skillSectors.get(skill.code);
        if (!all) skillSectors.set(skill.code, [sector.code]);
        else if (!all.includes(sector.code)) all.push(sector.code);
        // Home sector: the one flagged `home`; before any flag is seen, the first sector listed (older gateway).
        if (skill.home && !homeSeen.has(skill.code)) {
          homeSeen.add(skill.code);
          skillSector.set(skill.code, sector.code);
        } else if (!skillSector.has(skill.code)) {
          skillSector.set(skill.code, sector.code);
        }
      }
    }
  }
  // Home first in each skill's list.
  for (const [code, list] of skillSectors) {
    const home = skillSector.get(code);
    if (home && list[0] !== home && list.includes(home)) skillSectors.set(code, [home, ...list.filter((c) => c !== home)]);
  }
  return {
    areas: [...areas],
    interestChips: [...interestChips],
    areaNames,
    sectorNames,
    skillNames,
    sectorArea,
    areaLabels,
    sectorLabels,
    skillLabels,
    skillSector,
    skillSectors,
  };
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
  options: { uniqueSkills?: boolean } = {},
): SearchEntry[] {
  const out: SearchEntry[] = [];
  for (const area of index.areas) {
    for (const sector of area.sectors ?? []) {
      if (kind === 'sector') {
        out.push(makeEntry(sector.code, index.sectorNames.get(sector.code) ?? sector.names, labelOf, area.code, area.code));
      } else {
        for (const skill of sector.skills ?? []) {
          // A skill listed in several sectors is one entry per sector, unless the caller wants each skill once (its home sector).
          if (options.uniqueSkills && index.skillSector.get(skill.code) !== sector.code) continue;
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


/** Unique key of a search row: a skill listed in two sectors is two rows. */
export function entryKey(e: { code: string; parentCode: string }): string {
  return `${e.code}|${e.parentCode}`;
}

/** Keeps the first row of each skill code (callers list the home sector first). */
export function uniqueByCode<T extends { code: string }>(rows: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const r of rows) {
    if (seen.has(r.code)) continue;
    seen.add(r.code);
    out.push(r);
  }
  return out;
}

/** True when one of `texts` contains every word of `filter` (accent- and case-free). Empty filter keeps everything. */
export function matchesFilter(filter: string, ...texts: Array<string | undefined>): boolean {
  const words = normaliseForSearch(filter).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  return texts.some((t) => !!t && words.every((w) => normaliseForSearch(t).includes(w)));
}
