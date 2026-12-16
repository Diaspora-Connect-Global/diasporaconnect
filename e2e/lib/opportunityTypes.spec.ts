/** Pure checks that every opportunity type is labelled, filterable and listed in Discover (no browser). */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { OpportunityTypeEnum } from '../../src/services/gql/types/opportunities';
import { TYPE_KEYS, parseType } from '../../src/components/opportunities/category/categoryFilters';
import { OPPORTUNITY_SOURCES } from '../../src/components/discover/discoverCategories';
import { OPPORTUNITY_TYPES } from '../../src/lib/opportunityDraft';

const TYPES = Object.values(OpportunityTypeEnum) as string[];
const LOCALES = ['en', 'de', 'fr', 'it', 'nl'];

test('every opportunity type has a real label in all five languages', () => {
    for (const locale of LOCALES) {
        const labels = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8')).redesign.opportunityTypes as Record<string, string>;
        for (const type of TYPES) {
            expect(labels[type], `${locale} label for ${type}`).toBeTruthy();
            expect(labels[type], `${locale} label for ${type} must not be the raw code`).not.toBe(type);
        }
    }
});

test('every opportunity type can be filtered on a category page, and ?type=INTERNSHIP is understood', () => {
    expect([...TYPE_KEYS].sort()).toEqual([...TYPES].sort());
    expect(parseType('INTERNSHIP')).toBe('INTERNSHIP');
    expect(parseType('NOPE')).toBeNull();
});

test('every opportunity type is listed by exactly one Discover row', () => {
    const listed = Object.values(OPPORTUNITY_SOURCES).flatMap((s) => s.types ?? []);
    expect([...listed].sort()).toEqual([...TYPES].sort());
    expect(OPPORTUNITY_SOURCES.jobs.types).toEqual(['EMPLOYMENT', 'CONTRACT', 'INTERNSHIP']);
});

test('every type the composer offers is a known type, and internships are offered', () => {
    for (const type of OPPORTUNITY_TYPES) expect(TYPES).toContain(type);
    expect(OPPORTUNITY_TYPES).toContain('INTERNSHIP');
});
