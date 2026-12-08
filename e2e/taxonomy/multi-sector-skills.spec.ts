/**
 * Pure unit tests (no browser) for phase 2 of the category list: skills listed in several sectors,
 * server-search hits, the sector sent with a skill, and the new message keys. Run like the others:
 *   E2E_BASE_URL=http://localhost:3111 npx playwright test e2e/taxonomy
 */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildSearchEntries,
  buildTaxonomyIndex,
  entryKey,
  matchesFilter,
  searchEntries,
  type TaxonomyArea,
} from '../../src/lib/taxonomyTree';
import { hitsToEntries, onePerSkill, type TaxonomySkillHit } from '../../src/lib/taxonomySkillSearch';
import { isSkillSectorInvalid } from '../../src/lib/taxonomySuggest';

// What `profileTaxonomy(locale: "de")` serves: labels, `home`, names on sectors only (none on skills).
const areas: TaxonomyArea[] = [
  {
    code: 'EDU',
    label: 'Bildung',
    sectors: [
      {
        code: 'SCHOOLS',
        label: 'Schulen',
        names: { en: 'Schools', de: 'Schulen' },
        skills: [
          { code: 'TEACHER', label: 'Lehrer', home: true },
          { code: 'TUTOR', label: 'Nachhilfelehrer', home: true },
          { code: 'ASSISTANT_A', label: 'Assistent', home: true },
        ],
      },
    ],
  },
  {
    code: 'FAITH',
    label: 'Glaube',
    sectors: [
      {
        code: 'MINISTRY',
        label: 'Seelsorge',
        names: { en: 'Ministry', de: 'Seelsorge' },
        skills: [
          { code: 'TEACHER', label: 'Lehrer', home: false },
          { code: 'ASSISTANT_B', label: 'Assistent', home: true },
        ],
      },
    ],
  },
];
const index = buildTaxonomyIndex(areas, []);
const labelOf = (c: string) => index.skillLabels.get(c) ?? c;

test.describe('skills in several sectors', () => {
  test('home sector and all sectors are indexed per skill code (home first)', () => {
    expect(index.skillSector.get('TEACHER')).toBe('SCHOOLS');
    expect(index.skillSectors.get('TEACHER')).toEqual(['SCHOOLS', 'MINISTRY']);
    expect(index.skillSectors.get('TUTOR')).toEqual(['SCHOOLS']);
  });

  test('home wins even when the non-home sector is listed first', () => {
    const idx = buildTaxonomyIndex(
      [
        { code: 'A', sectors: [{ code: 'S1', skills: [{ code: 'X', home: false }] }] },
        { code: 'B', sectors: [{ code: 'S2', skills: [{ code: 'X', home: true }] }] },
      ],
      [],
    );
    expect(idx.skillSector.get('X')).toBe('S2');
    expect(idx.skillSectors.get('X')).toEqual(['S2', 'S1']);
  });

  test('without any `home` flag (older gateway) the first sector is the home sector', () => {
    const idx = buildTaxonomyIndex([{ code: 'A', sectors: [{ code: 'S1', skills: [{ code: 'X' }] }, { code: 'S2', skills: [{ code: 'X' }] }] }], []);
    expect(idx.skillSector.get('X')).toBe('S1');
  });

  test('labels map by code from the served label', () => {
    expect(index.skillLabels.get('TEACHER')).toBe('Lehrer');
    expect(index.sectorLabels.get('MINISTRY')).toBe('Seelsorge');
    expect(index.areaLabels.get('FAITH')).toBe('Glaube');
    expect(index.skillNames.size).toBe(0);
  });

  test('the new sector has a static fallback label in every locale (read from the label table source)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/lib/profileTaxonomy.ts'), 'utf8');
    const line = src.split('\n').find((l) => l.trim().startsWith('OFFICE_ADMINISTRATION:')) ?? '';
    expect(line).toContain("en: 'Office & administration'");
    expect(line).toContain("de: 'Büro & Verwaltung'");
    expect(line).toContain("fr: 'Secrétariat et administration'");
    expect(line).toContain("it: 'Segreteria e amministrazione'");
    expect(line).toContain("nl: 'Kantoor en administratie'");
  });

  test('search entries: one row per (skill, sector); `uniqueSkills` lists each skill once under its home sector', () => {
    const all = buildSearchEntries('skill', index, labelOf, 'de');
    expect(all.filter((e) => e.code === 'TEACHER').map((e) => e.parentCode).sort()).toEqual(['MINISTRY', 'SCHOOLS']);
    expect(new Set(all.map(entryKey)).size).toBe(all.length);
    const once = buildSearchEntries('skill', index, labelOf, 'de', { uniqueSkills: true });
    expect(once.filter((e) => e.code === 'TEACHER').map((e) => e.parentCode)).toEqual(['SCHOOLS']);
    expect(new Set(once.map((e) => e.code)).size).toBe(once.length);
  });

  test('local fallback (server search down) matches the served label only: skills carry no other names', () => {
    const all = buildSearchEntries('skill', index, labelOf, 'de');
    expect(searchEntries(all, 'lehrer').map((e) => e.code)).toContain('TEACHER');
    expect(searchEntries(all, 'teacher')).toEqual([]);
  });

  test('the sector filter box matches every word of the label, accent- and case-free', () => {
    expect(matchesFilter('', 'x')).toBe(true);
    expect(matchesFilter('NACHHILFE', 'Nachhilfelehrer')).toBe(true);
    expect(matchesFilter('büro', 'Buro & Verwaltung')).toBe(true);
    expect(matchesFilter('musik', 'Nachhilfelehrer')).toBe(false);
  });
});

test.describe('server search hits', () => {
  const hits: TaxonomySkillHit[] = [
    { skillCode: 'TEACHER', sectorCode: 'MINISTRY', home: false, label: 'Lehrer', matchedName: 'Teacher' },
    { skillCode: 'TEACHER', sectorCode: 'SCHOOLS', home: true, label: 'Lehrer', matchedName: null },
    { skillCode: 'TEACHER', sectorCode: 'SCHOOLS', home: true, label: 'Lehrer', matchedName: null }, // repeated row
    { skillCode: 'TUTOR', sectorCode: 'SCHOOLS', home: true, label: 'Nachhilfelehrer' },
  ];

  test('each hit becomes one row under ITS sector, with the matched name and the area of that sector', () => {
    const rows = hitsToEntries(hits, index);
    expect(rows.map(entryKey)).toEqual(['TEACHER|MINISTRY', 'TEACHER|SCHOOLS', 'TUTOR|SCHOOLS']);
    expect(rows[0]).toMatchObject({ code: 'TEACHER', parentCode: 'MINISTRY', areaCode: 'FAITH', label: 'Lehrer', matchedName: 'Teacher' });
    expect(rows[1].matchedName).toBeUndefined();
    expect(rows[1].areaCode).toBe('EDU');
  });

  test('junk hits and null replies are tolerated', () => {
    expect(hitsToEntries(null, index)).toEqual([]);
    expect(hitsToEntries([{ skillCode: '', sectorCode: 'S', home: false, label: 'x' }], index)).toEqual([]);
    expect(hitsToEntries([{ skillCode: 'A', sectorCode: 'GONE', home: true, label: ' ' }], index)[0]).toMatchObject({ areaCode: '', label: 'A' });
  });

  test('onePerSkill keeps rank order and prefers the home sector', () => {
    expect(onePerSkill(hits).map((h) => `${h.skillCode}|${h.sectorCode}`)).toEqual(['TEACHER|SCHOOLS', 'TUTOR|SCHOOLS']);
    expect(onePerSkill(null)).toEqual([]);
  });
});

test.describe('a skill picked under a sector it is not listed in', () => {
  const refusal = { errors: [{ message: 'English server text', extensions: { code: 'TAXONOMY_SKILL_SECTOR_INVALID' } }] };
  test('is recognised in both Apollo error shapes and never confused with other codes', () => {
    expect(isSkillSectorInvalid(refusal)).toBe(true);
    expect(isSkillSectorInvalid({ graphQLErrors: refusal.errors })).toBe(true);
    expect(isSkillSectorInvalid({ errors: [{ extensions: { code: 'TAXONOMY_SECTOR_UNKNOWN' } }] })).toBe(false);
    expect(isSkillSectorInvalid(new Error('x'))).toBe(false);
    expect(isSkillSectorInvalid(undefined)).toBe(false);
  });
});

test.describe('phase 2 messages', () => {
  test('every new key exists, translated, with its placeholders, in every locale', () => {
    const dir = path.join(__dirname, '../../messages');
    const load = (f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const en = load('en.json');
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const m = load(file);
      for (const key of ['searching', 'filterSkillsInSector', 'filterSkillsPlaceholder', 'noFilterMatches', 'skillSectorInvalid']) {
        expect(typeof m.taxonomyPicker[key], `${file}: taxonomyPicker.${key}`).toBe('string');
        if (file !== 'en.json') expect(m.taxonomyPicker[key], `${file}: ${key} left in English`).not.toBe(en.taxonomyPicker[key]);
      }
      expect(m.taxonomyPicker.filterSkillsInSector, file).toContain('{sector}');
      expect(m.taxonomyPicker.noFilterMatches, file).toContain('{query}');
      for (const key of ['creditsTitle', 'escoCredit', 'escoAdapted']) {
        expect(typeof m.legal[key], `${file}: legal.${key}`).toBe('string');
        if (file !== 'en.json') expect(m.legal[key], `${file}: legal.${key} left in English`).not.toBe(en.legal[key]);
      }
      expect(m.legal.escoAdapted, file).toContain('1.2.1');
    }
    expect(en.legal.escoCredit).toBe('This service uses the ESCO classification of the European Commission.');
    expect(en.legal.escoAdapted).toBe('Occupation names are adapted from ESCO v1.2.1.');
  });
});
