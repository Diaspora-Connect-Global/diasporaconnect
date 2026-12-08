'use client';

import { useCallback, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, X } from 'lucide-react';
import { buildFlatEntries, buildSearchEntries, matchesFilter, type SearchEntry } from '@/lib/taxonomyTree';
import { hitsToEntries } from '@/lib/taxonomySkillSearch';
import { taxonomyOptions, useTaxonomyLabels } from '@/lib/profileTaxonomy';
import { TAXONOMY_FEATURES } from '@/lib/taxonomyFeatures';
import { useTaxonomySkillSearch, type useProfileTaxonomy } from '@/services/gql/taxonomy';
import { TaxonomyCombobox } from './TaxonomyCombobox';
import { SuggestSkillForm, type SectorChoice } from './SuggestSkillForm';

type Taxonomy = ReturnType<typeof useProfileTaxonomy>;

/** Same shape as the Option the profile's add-skill flow already submits (id = the skill CODE). */
export interface SkillOption {
  id: string;
  label: string;
  /** Sector the skill was picked under (the browsed sector, or the search hit's sector). Sent as `sectorCode`. */
  sectorCode?: string;
}

/** Browse lists longer than this get a filter box. */
const FILTER_BOX_MIN = 12;

const SELECT_CLASS =
  'h-12 w-full min-w-0 truncate rounded-lg border border-border-subtle bg-surface-default px-3 text-base text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-brand md:h-10 md:text-sm';

interface SkillPickerProps {
  taxonomy: Taxonomy;
  selected: SkillOption[];
  onChange: (next: SkillOption[]) => void;
  /** Skill codes already on the profile: not offered again. */
  haveCodes: ReadonlySet<string>;
  idPrefix: string;
}

/**
 * Add skills by searching every skill by name, or by browsing area → sector.
 * Picking an entry toggles it in `selected` (with the sector it was picked under);
 * the caller keeps submitting the codes. A skill listed in several sectors shows up
 * once per sector in search and under each sector when browsing. With no tree (an older gateway) it searches the
 * flat skill list instead.
 */
export function SkillPicker({ taxonomy, selected, onChange, haveCodes, idPrefix }: SkillPickerProps) {
  const t = useTranslations('taxonomyPicker');
  const labels = useTaxonomyLabels();
  const { index } = taxonomy;
  const hasTree = index.areas.length > 0;

  const [area, setArea] = useState('');
  const [sector, setSector] = useState('');
  const [suggesting, setSuggesting] = useState(false);
  const [sectorFilter, setSectorFilter] = useState('');
  const { search: searchSkills } = useTaxonomySkillSearch();
  /** Search-path suggestion: the typed text. `key` remounts the form so a new search starts clean. */
  const [searchSuggest, setSearchSuggest] = useState<{ text: string; key: number } | null>(null);

  const chosenCodes = useMemo(() => new Set(selected.map((s) => s.id)), [selected]);
  // What the search marks as "Selected": picked now, or already on the profile.
  const markedCodes = useMemo(() => new Set([...chosenCodes, ...haveCodes]), [chosenCodes, haveCodes]);

  const entries = useMemo<SearchEntry[]>(() => {
    if (hasTree) return buildSearchEntries('skill', index, labels.skill, labels.locale);
    return buildFlatEntries(taxonomy.skills, labels.skill, labels.locale);
  }, [hasTree, index, taxonomy.skills, labels.skill, labels.locale]);

  const areaOptions = useMemo(() => taxonomyOptions(index.areas.map((a) => a.code), labels.area, labels.locale), [index.areas, labels.area, labels.locale]);
  const sectorOptions = useMemo(() => {
    const found = index.areas.find((a) => a.code === area);
    return taxonomyOptions((found?.sectors ?? []).map((s) => s.code), labels.sector, labels.locale);
  }, [index.areas, area, labels.sector, labels.locale]);
  const skillOptions = useMemo(() => {
    const found = index.areas.find((a) => a.code === area)?.sectors.find((s) => s.code === sector);
    return taxonomyOptions((found?.skills ?? []).map((s) => s.code), labels.skill, labels.locale);
  }, [index.areas, area, sector, labels.skill, labels.locale]);
  const shownSkillOptions = useMemo(
    () => (sectorFilter.trim() ? skillOptions.filter((o) => matchesFilter(sectorFilter, o.label)) : skillOptions),
    [skillOptions, sectorFilter],
  );

  const serverSearch = useCallback(
    async (query: string, signal: AbortSignal) => hitsToEntries(await searchSkills(query, { signal }), index),
    [searchSkills, index],
  );

  const sectorChoice = useMemo<SectorChoice>(
    () => ({
      areas: areaOptions,
      sectorsOf: (areaCode) => taxonomyOptions((index.areas.find((a) => a.code === areaCode)?.sectors ?? []).map((s) => s.code), labels.sector, labels.locale),
      initialAreaCode: area,
      initialSectorCode: sector,
    }),
    [areaOptions, index.areas, labels.sector, labels.locale, area, sector],
  );

  /**
   * Picks a skill under `sectorCode`. Picking it again under the SAME sector removes it; under
   * another sector moves it there (a skill is added once, under one sector).
   */
  const toggle = (code: string, label: string, sectorCode?: string) => {
    if (haveCodes.has(code)) return;
    const current = selected.find((s) => s.id === code);
    if (current && (!sectorCode || current.sectorCode === sectorCode)) {
      onChange(selected.filter((s) => s.id !== code));
    } else if (current) {
      onChange(selected.map((s) => (s.id === code ? { id: code, label, sectorCode } : s)));
    } else {
      onChange([...selected, { id: code, label, ...(sectorCode ? { sectorCode } : {}) }]);
    }
  };

  return (
    <div className="space-y-4">
      {selected.length > 0 && (
        <div>
          <p className="mb-1 text-sm font-medium text-text-primary">{t('selectedSkills')}</p>
          <ul className="flex flex-wrap gap-2">
            {selected.map((s) => (
              <li key={s.id} className="flex max-w-full min-w-0 items-center gap-1 rounded-full bg-surface-brand-light/40 py-1 pl-3 pr-1 text-sm text-text-primary">
                <span className="min-w-0 break-words">{s.label}</span>
                <button
                  type="button"
                  onClick={() => onChange(selected.filter((x) => x.id !== s.id))}
                  aria-label={t('removeSkill', { name: s.label })}
                  className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-brand"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <TaxonomyCombobox
        entries={entries}
        label={t('searchSkills')}
        placeholder={t('searchSkillsPlaceholder')}
        selectedCodes={markedCodes}
        suffix={(e) => (e.parentCode ? labels.sector(e.parentCode) : '')}
        describe={(e) => (e.areaCode ? labels.area(e.areaCode) : '')}
        serverSearch={hasTree ? serverSearch : undefined}
        onSelect={(e) => toggle(e.code, e.label, e.parentCode || undefined)}
        onSuggest={TAXONOMY_FEATURES.suggestSkill && hasTree ? (text) => setSearchSuggest({ text, key: Date.now() }) : undefined}
      />

      {searchSuggest && (
        <SuggestSkillForm
          key={searchSuggest.key}
          initialText={searchSuggest.text}
          sectorChoice={sectorChoice}
          onDone={() => setSearchSuggest(null)}
        />
      )}

      {hasTree && (
        <fieldset className="min-w-0 space-y-3">
          <legend className="mb-1 text-sm font-medium text-text-primary">{t('orBrowse')}</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor={`${idPrefix}-area`} className="mb-1 block text-xs font-medium text-text-secondary">
                {t('area')}
              </label>
              <select
                id={`${idPrefix}-area`}
                value={area}
                onChange={(e) => {
                  setArea(e.target.value);
                  setSector('');
                  setSectorFilter('');
                  setSuggesting(false);
                }}
                className={SELECT_CLASS}
              >
                <option value="">{t('chooseArea')}</option>
                {areaOptions.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor={`${idPrefix}-sector`} className="mb-1 block text-xs font-medium text-text-secondary">
                {t('sector')}
              </label>
              <select
                id={`${idPrefix}-sector`}
                value={sector}
                disabled={!area}
                onChange={(e) => {
                  setSector(e.target.value);
                  setSectorFilter('');
                  setSuggesting(false);
                }}
                className={`${SELECT_CLASS} disabled:opacity-60`}
              >
                <option value="">{area ? t('chooseSector') : t('chooseAreaFirst')}</option>
                {sectorOptions.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {sector && (
            <div className="rounded-lg border border-border-subtle">
              <p className="break-words px-3 pt-2 text-sm font-medium text-text-primary">{t('skillsInSector', { sector: labels.sector(sector) })}</p>
              {skillOptions.length === 0 ? (
                <p className="px-3 py-2 text-sm text-text-secondary">{t('noSkillsInSector')}</p>
              ) : (
                <>
                  {skillOptions.length > FILTER_BOX_MIN && (
                    <div className="px-3 pb-1 pt-2">
                      <label htmlFor={`${idPrefix}-filter`} className="sr-only">
                        {t('filterSkillsInSector', { sector: labels.sector(sector) })}
                      </label>
                      <input
                        id={`${idPrefix}-filter`}
                        type="text"
                        value={sectorFilter}
                        onChange={(e) => setSectorFilter(e.target.value)}
                        maxLength={80}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={t('filterSkillsPlaceholder')}
                        className="h-12 w-full min-w-0 rounded-lg border border-border-subtle bg-surface-default px-3 text-base text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-brand md:h-10 md:text-sm"
                      />
                    </div>
                  )}
                  {shownSkillOptions.length === 0 ? (
                    <p className="break-words px-3 py-2 text-sm text-text-secondary">{t('noFilterMatches', { query: sectorFilter.trim() })}</p>
                  ) : (
                    <ul className="max-h-56 overflow-y-auto overscroll-contain py-1">
                      {shownSkillOptions.map((o) => {
                        const have = haveCodes.has(o.code);
                        const id = `${idPrefix}-skill-${o.code}`;
                        const picked = selected.some((x) => x.id === o.code && (!x.sectorCode || x.sectorCode === sector));
                        return (
                          <li key={o.code}>
                            <label htmlFor={id} className={`flex min-h-11 items-start gap-3 px-3 py-2 ${have ? 'opacity-70' : 'cursor-pointer hover:bg-surface-subtle'}`}>
                              <input
                                id={id}
                                type="checkbox"
                                checked={have || picked}
                                disabled={have}
                                onChange={() => toggle(o.code, o.label, sector)}
                                className="mt-0.5 size-5 shrink-0 accent-[#186682] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#186682]"
                              />
                              <span className="min-w-0 flex-1 break-words text-sm text-text-primary">
                                {o.label}
                                {have && <span className="ml-2 text-xs text-text-secondary">({t('alreadyAdded')})</span>}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              )}

              {TAXONOMY_FEATURES.suggestSkill && (
                <div className="border-t border-border-subtle p-2">
                  {suggesting ? (
                    <SuggestSkillForm sectorCode={sector} sectorName={labels.sector(sector)} onDone={() => setSuggesting(false)} />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSuggesting(true)}
                      className="flex min-h-11 w-full items-center gap-2 rounded-md px-1 text-left text-sm font-medium text-text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-brand"
                    >
                      <Plus className="size-4 shrink-0" aria-hidden />
                      <span className="min-w-0 break-words">{t('otherSuggest')}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </fieldset>
      )}
    </div>
  );
}
