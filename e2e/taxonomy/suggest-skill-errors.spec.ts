/**
 * Pure unit tests (no browser) for "suggest a skill": the 2..80 limit, the error-code mapping,
 * the "success only on `true` with no errors" rule (Apollo `errorPolicy: 'all'` RESOLVES refused
 * mutations), and that every message key exists in every locale. Run under the Playwright runner:
 *   E2E_BASE_URL=http://localhost:3111 npx playwright test e2e/taxonomy
 * (`E2E_BASE_URL` set to anything skips starting a dev server; this spec never contacts it.)
 */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {
  SUGGESTION_MAX,
  SUGGESTION_MIN,
  SUGGEST_ERROR_MESSAGE_KEY,
  isValidSuggestion,
  outcomeFromError,
  outcomeFromResult,
} from '../../src/lib/taxonomySuggest';
import { TAXONOMY_FEATURES } from '../../src/lib/taxonomyFeatures';

const refusal = (code: string) => ({ errors: [{ message: 'English server text', extensions: { code } }] });

test.describe('suggest a skill', () => {
  test('the feature is on', () => {
    expect(TAXONOMY_FEATURES.suggestSkill).toBe(true);
  });

  test('enforces 2 to 80 characters on the trimmed text', () => {
    expect([SUGGESTION_MIN, SUGGESTION_MAX]).toEqual([2, 80]);
    expect(isValidSuggestion('')).toBe(false);
    expect(isValidSuggestion(' a ')).toBe(false);
    expect(isValidSuggestion(' ab ')).toBe(true);
    expect(isValidSuggestion('x'.repeat(80))).toBe(true);
    expect(isValidSuggestion('x'.repeat(81))).toBe(false);
  });

  test('maps each error code to its own outcome, in either Apollo error shape', () => {
    const cases: Array<[string, string]> = [
      ['TAXONOMY_SUGGESTION_INVALID', 'invalid'],
      ['TAXONOMY_SECTOR_UNKNOWN', 'sectorUnknown'],
      ['RATE_LIMITED', 'rateLimited'],
      ['RATE_LIMIT_UNAVAILABLE', 'rateLimitUnavailable'],
      ['TAXONOMY_UNAVAILABLE', 'unavailable'],
    ];
    for (const [code, outcome] of cases) {
      expect(outcomeFromError(refusal(code))).toBe(outcome);
      expect(outcomeFromError({ graphQLErrors: refusal(code).errors })).toBe(outcome);
      expect(outcomeFromError({ cause: refusal(code) })).toBe(outcome);
    }
  });

  test('unknown codes, missing codes and network errors fall back to the generic failure', () => {
    expect(outcomeFromError(refusal('SOMETHING_NEW'))).toBe('failed');
    expect(outcomeFromError(new Error('Failed to fetch'))).toBe('failed');
    expect(outcomeFromError(null)).toBe('failed');
  });

  test('success only on data true with no errors (a refused mutation resolves with errors)', () => {
    expect(outcomeFromResult({ data: { suggestTaxonomySkill: true } })).toBe('sent');
    expect(outcomeFromResult({ data: { suggestTaxonomySkill: false } })).toBe('failed');
    expect(outcomeFromResult({ data: null })).toBe('failed');
    expect(outcomeFromResult(undefined)).toBe('failed');
    expect(outcomeFromResult({ data: null, error: refusal('RATE_LIMITED') })).toBe('rateLimited');
    expect(outcomeFromResult({ data: null, errors: refusal('TAXONOMY_SECTOR_UNKNOWN').errors })).toBe('sectorUnknown');
    // Even a `true` payload is not success when errors came with it.
    expect(outcomeFromResult({ data: { suggestTaxonomySkill: true }, errors: refusal('RATE_LIMITED').errors })).toBe('rateLimited');
  });

  test('every message key exists, translated, in every locale', () => {
    const dir = path.join(__dirname, '../../messages');
    const en = JSON.parse(fs.readFileSync(path.join(dir, 'en.json'), 'utf8')).taxonomyPicker;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const picker = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')).taxonomyPicker;
      for (const key of Object.values(SUGGEST_ERROR_MESSAGE_KEY)) {
        expect(typeof picker[key], `${file}: ${key}`).toBe('string');
        expect(picker[key].length, `${file}: ${key}`).toBeGreaterThan(10);
        if (file !== 'en.json') expect(picker[key], `${file}: ${key} left in English`).not.toBe(en[key]);
      }
    }
  });
});
