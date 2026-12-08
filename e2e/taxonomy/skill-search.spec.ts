/**
 * Pure unit tests (no browser) for the multi-language category search. Run under the Playwright runner:
 *   E2E_BASE_URL=http://localhost:3111 npx playwright test e2e/taxonomy
 * (`E2E_BASE_URL` set to anything skips starting a dev server; this spec never contacts it.)
 */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildFlatEntries,
  buildSearchEntries,
  buildTaxonomyIndex,
  localName,
  normaliseForSearch,
  searchEntries,
  type TaxonomyArea,
} from '../../src/lib/taxonomyTree';

const areas: TaxonomyArea[] = [
  {
    code: 'TRADES',
    names: { en: 'Trades', de: 'Handwerk', fr: 'Métiers', it: 'Mestieri', nl: 'Ambachten' },
    sectors: [
      {
        code: 'BUILDING',
        names: { en: 'Building', de: 'Bauwesen', fr: 'Bâtiment', it: 'Edilizia', nl: 'Bouw' },
        skills: [
          { code: 'PLUMBER', names: { en: 'Plumber', de: 'Klempner', fr: 'Plombier', it: 'Idraulico', nl: 'Loodgieter' } },
          { code: 'PLUMBING_SUPPLY', names: { en: 'Plumbing supplies', de: 'Sanitärbedarf', fr: 'Fournitures', it: 'Forniture', nl: 'Leveringen' } },
          { code: 'ELECTRICIAN', names: { en: 'Electrician', de: 'Elektriker', fr: 'Électricien', it: 'Elettricista', nl: 'Elektricien' } },
          { code: 'STREET', names: { en: 'Road works', de: 'Straßenbau', fr: null, it: '', nl: 'Wegenbouw' } },
        ],
      },
    ],
  },
  {
    code: 'EDU',
    names: { en: 'Education', de: 'Bildung', fr: 'Éducation', it: 'Istruzione', nl: 'Onderwijs' },
    sectors: [
      {
        code: 'SCHOOLS',
        names: { en: 'Schools', de: 'Schulen', fr: 'École', it: 'Scuole', nl: 'Scholen' },
        skills: [{ code: 'TUTOR', names: { en: 'Tutor', de: 'Nachhilfelehrer', fr: 'Répétiteur', it: 'Tutor', nl: 'Bijlesgever' } }],
      },
    ],
  },
];
const index = buildTaxonomyIndex(areas, []);
const labelEn = (map: ReadonlyMap<string, { en: string }>) => (code: string) => map.get(code)?.en ?? code;
const skills = buildSearchEntries('skill', index, labelEn(index.skillNames), 'en');
const sectors = buildSearchEntries('sector', index, labelEn(index.sectorNames), 'en');
const codes = (r: { code: string }[]) => r.map((e) => e.code);

test.describe('multi-language skill search', () => {
  test('a German, French, Italian and Dutch name finds the skill whose label is English, with the matched name', () => {
    for (const [q, name] of [['klempner', 'Klempner'], ['plombier', 'Plombier'], ['idraulico', 'Idraulico'], ['loodgieter', 'Loodgieter']] as const) {
      const r = searchEntries(skills, q);
      expect(codes(r), q).toEqual(['PLUMBER']);
      expect(r[0].matchedName).toBe(name);
      expect(r[0].label).toBe('Plumber');
    }
  });

  test('a match on the label carries no matchedName', () => {
    const r = searchEntries(skills, 'plumber');
    expect(r[0].code).toBe('PLUMBER');
    expect(r[0].matchedName).toBeUndefined();
  });

  test('is accent-free, case-free, and folds ß', () => {
    expect(codes(searchEntries(skills, 'electricien'))).toEqual(['ELECTRICIAN']); // Électricien (fr/nl) + label starts "Electric"
    expect(codes(searchEntries(skills, 'ELEKTRIKER'))).toEqual(['ELECTRICIAN']);
    expect(normaliseForSearch('Straße')).toBe('strasse');
    expect(codes(searchEntries(skills, 'strasse'))).toEqual(['STREET']);
    expect(codes(searchEntries(sectors, 'ecole'))).toEqual(['SCHOOLS']);
    expect(searchEntries(sectors, 'ecole')[0].matchedName).toBe('École'); // the English label is "Schools"; the French name is shown
  });

  test('ranks label starts-with, label contains, other-name starts-with, other-name contains', () => {
    const idx = buildTaxonomyIndex(
      [
        {
          code: 'A',
          names: { en: 'A' },
          sectors: [
            {
              code: 'S',
              names: { en: 'S' },
              skills: [
                { code: 'D_OTHER_CONTAINS', names: { en: 'Aaa', de: 'Xxpumpe' } },
                { code: 'C_OTHER_STARTS', names: { en: 'Bbb', de: 'Pumpenbauer' } },
                { code: 'B_LABEL_CONTAINS', names: { en: 'Heat pump fitter' } },
                { code: 'A_LABEL_STARTS', names: { en: 'Pump technician' } },
              ],
            },
          ],
        },
      ],
      [],
    );
    const entries = buildSearchEntries('skill', idx, (c) => idx.skillNames.get(c)!.en, 'en');
    const r = searchEntries(entries, 'pump');
    expect(codes(r)).toEqual(['A_LABEL_STARTS', 'B_LABEL_CONTAINS', 'C_OTHER_STARTS', 'D_OTHER_CONTAINS']);
    expect(r.map((e) => e.matchedName)).toEqual([undefined, undefined, 'Pumpenbauer', 'Xxpumpe']);
  });

  test('words split across two different languages’ names do not match', () => {
    // "klempner" is German, "loodgieter" Dutch: both belong to PLUMBER but never together.
    expect(searchEntries(skills, 'klempner loodgieter')).toEqual([]);
    // Words inside ONE other name still all have to match.
    expect(codes(searchEntries(skills, 'sanitar bedarf'))).toEqual(['PLUMBING_SUPPLY']);
  });

  test('other names are deduped and never repeat the label', () => {
    const tutor = skills.find((e) => e.code === 'TUTOR')!;
    expect(tutor.others!.map((o) => o.text)).toEqual(['Nachhilfelehrer', 'Répétiteur', 'Bijlesgever']); // "Tutor" (it) = the label
    const street = skills.find((e) => e.code === 'STREET')!;
    expect(street.others!.map((o) => o.text)).toEqual(['Straßenbau', 'Wegenbouw']); // null and '' skipped
  });

  test('sector entries also match their other names', () => {
    const r = searchEntries(sectors, 'bauwesen');
    expect(codes(r)).toEqual(['BUILDING']);
    expect(r[0].matchedName).toBe('Bauwesen');
    expect(r[0].parentCode).toBe('TRADES');
  });

  test('flat entries (older gateway) match the label only', () => {
    const flat = buildFlatEntries(['PLUMBER', 'TUTOR'], (c) => (c === 'PLUMBER' ? 'Plumber' : 'Tutor'), 'en');
    expect(flat.every((e) => e.others === undefined)).toBe(true);
    expect(codes(searchEntries(flat, 'plum'))).toEqual(['PLUMBER']);
    expect(searchEntries(flat, 'klempner')).toEqual([]);
  });

  test('empty or blank query finds nothing; the limit holds, also across ranks', () => {
    expect(searchEntries(skills, '')).toEqual([]);
    expect(searchEntries(skills, '   ')).toEqual([]);
    const many = Array.from({ length: 200 }, (_, i) => ({
      code: `C${i}`,
      label: `Pump ${i}`,
      norm: `pump ${i}`,
      parentCode: 'S',
      areaCode: 'A',
      others: [{ norm: 'pumpe', text: 'Pumpe' }],
    }));
    expect(searchEntries(many, 'pump', 50)).toHaveLength(50);
    expect(searchEntries(many, 'pump', 7)).toHaveLength(7);
    const onlyOthers = many.map((e) => ({ ...e, label: 'Zzz', norm: 'zzz' }));
    expect(searchEntries(onlyOthers, 'pump', 5)).toHaveLength(5);
  });

  test('localName never falls back to English', () => {
    expect(localName({ en: 'X', de: null }, 'de')).toBe('');
  });

  test('existing callers still compile against the entry shape (SectorPicker / People filter use these exports)', () => {
    const e = skills[0];
    const { code, label, norm, parentCode, areaCode } = e;
    expect([code, label, norm, parentCode, areaCode].every((v) => typeof v === 'string')).toBe(true);
  });

  test('every new message key exists, translated, in every locale', () => {
    const dir = path.join(__dirname, '../../messages');
    const en = JSON.parse(fs.readFileSync(path.join(dir, 'en.json'), 'utf8')).taxonomyPicker;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const picker = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')).taxonomyPicker;
      for (const key of ['matchedAs', 'suggestAction', 'noResultsCanSuggest', 'suggestLabelNeutral']) {
        expect(typeof picker[key], `${file}: ${key}`).toBe('string');
        if (file !== 'en.json') expect(picker[key], `${file}: ${key} left in English`).not.toBe(en[key]);
      }
      expect(picker.matchedAs, file).toContain('{name}');
      expect(picker.suggestAction, file).toContain('{query}');
      expect(picker.noResultsCanSuggest, file).toContain('{query}');
    }
  });
});
