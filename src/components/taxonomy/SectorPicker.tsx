'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { buildSearchEntries, type SearchEntry } from '@/lib/taxonomyTree';
import { taxonomyOptions, useTaxonomyLabels } from '@/lib/profileTaxonomy';
import type { useProfileTaxonomy } from '@/services/gql/taxonomy';
import { TaxonomyCombobox } from './TaxonomyCombobox';

type Taxonomy = ReturnType<typeof useProfileTaxonomy>;

const SELECT_CLASS =
  'h-12 w-full min-w-0 truncate rounded-lg border border-border-subtle bg-surface-default px-3 text-base text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-brand disabled:opacity-60 md:h-10 md:text-sm';

interface SectorPickerProps {
  taxonomy: Taxonomy;
  /** The chosen sector code, or '' for none. */
  value: string;
  onChange: (code: string) => void;
  /** Prefix for element ids, unique per mounted picker. */
  idPrefix: string;
  describedBy?: string;
}

/**
 * Pick one sector: search by name, or pick an area and then a sector. The area
 * only narrows the sector list; it never changes the chosen value by itself.
 * With no tree (an older gateway) it falls back to the flat sector list.
 */
export function SectorPicker({ taxonomy, value, onChange, idPrefix, describedBy }: SectorPickerProps) {
  const t = useTranslations('taxonomyPicker');
  const labels = useTaxonomyLabels();
  const { index } = taxonomy;
  const hasTree = index.areas.length > 0;

  const valueArea = value ? index.sectorArea.get(value) ?? '' : '';
  const [browseArea, setBrowseArea] = useState('');
  const area = browseArea || valueArea;

  const areaOptions = useMemo(
    () => taxonomyOptions(index.areas.map((a) => a.code), labels.area, labels.locale),
    [index.areas, labels.area, labels.locale],
  );
  const sectorsOfArea = useMemo(() => {
    const found = index.areas.find((a) => a.code === area);
    return taxonomyOptions((found?.sectors ?? []).map((s) => s.code), labels.sector, labels.locale);
  }, [index.areas, area, labels.sector, labels.locale]);
  const flatOptions = useMemo(
    () => (hasTree ? [] : taxonomyOptions(taxonomy.sectors, labels.sector, labels.locale)),
    [hasTree, taxonomy.sectors, labels.sector, labels.locale],
  );
  const entries = useMemo(() => buildSearchEntries('sector', index, labels.sector, labels.locale), [index, labels.sector, labels.locale]);
  const selected = useMemo(() => new Set(value ? [value] : []), [value]);

  const pickFromSearch = (entry: SearchEntry) => {
    setBrowseArea('');
    onChange(entry.code);
  };

  if (!hasTree) {
    return (
      <div className="space-y-1">
        <label htmlFor={`${idPrefix}-flat`} className="block text-sm font-medium text-text-primary">
          {t('sector')}
        </label>
        <select
          id={`${idPrefix}-flat`}
          value={flatOptions.some((o) => o.code === value) ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          disabled={flatOptions.length === 0}
          aria-describedby={describedBy}
          className={SELECT_CLASS}
        >
          <option value="">{t('chooseSector')}</option>
          {flatOptions.map((o) => (
            <option key={o.code} value={o.code}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <TaxonomyCombobox
        entries={entries}
        label={t('searchSectors')}
        placeholder={t('searchSectorsPlaceholder')}
        selectedCodes={selected}
        describe={(e) => labels.area(e.areaCode)}
        onSelect={pickFromSearch}
      />

      <fieldset className="min-w-0 space-y-3">
        <legend className="mb-1 text-sm font-medium text-text-primary">{t('orBrowse')}</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor={`${idPrefix}-area`} className="mb-1 block text-xs font-medium text-text-secondary">
              {t('area')}
            </label>
            <select id={`${idPrefix}-area`} value={area} onChange={(e) => setBrowseArea(e.target.value)} className={SELECT_CLASS}>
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
              value={sectorsOfArea.some((o) => o.code === value) ? value : ''}
              onChange={(e) => e.target.value && onChange(e.target.value)}
              disabled={!area}
              aria-describedby={describedBy}
              className={SELECT_CLASS}
            >
              <option value="">{area ? t('chooseSector') : t('chooseAreaFirst')}</option>
              {sectorsOfArea.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </fieldset>
    </div>
  );
}
