/**
 * Phase 2 skill picker in a real browser, against faked GraphQL: server search lists a skill once per
 * sector it is listed in, the sector it was picked under is what gets saved, browsing a sector and
 * filtering it works, and nothing overflows or shows an internal code at phone, tablet and desktop widths.
 * Also checks the ESCO credit on the About page. Run with a dev server:
 *   E2E_BASE_URL=http://localhost:3000 npx playwright test e2e/taxonomy/picker-layout.spec.ts
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { openBrowser } from '../support/browser';
import { UUID, open } from '../redesign/fixtures';

let browser: Browser;
test.beforeAll(async () => {
    browser = await openBrowser();
});
test.afterAll(async () => {
    await browser?.close();
});

const names = (en: string) => ({ __typename: 'TaxonomyNames', en, de: null, fr: null, it: null, nl: null });
const skill = (code: string, label: string, home: boolean) => ({ __typename: 'TaxonomySkill', code, label, home });

// What `profileTaxonomy(locale: "en")` serves after the trim: labels everywhere, names on sectors only.
const TAXONOMY = {
    profileTaxonomy: {
        __typename: 'ProfileTaxonomy',
        sectors: [],
        skills: [],
        version: 5,
        areas: [
            {
                __typename: 'TaxonomyArea',
                code: 'EDUCATION_AREA',
                label: 'Education',
                interest: true,
                sectors: [
                    {
                        __typename: 'TaxonomySector',
                        code: 'SCHOOLS',
                        label: 'Schools and early learning with a long sector name',
                        interest: true,
                        names: names('Schools and early learning with a long sector name'),
                        skills: [
                            skill('TEACHER', 'Teacher', true),
                            skill('TUTOR', 'Private tutor', true),
                            skill('SPECIAL_EDUCATIONAL_NEEDS_COORDINATOR', 'Special educational needs coordinator', true),
                            // More than 12 skills, so the sector list gets its filter box.
                            ...['Head teacher', 'School librarian', 'Music teacher', 'Art teacher', 'Science teacher', 'Language teacher', 'School counsellor', 'Teaching assistant', 'Exam invigilator', 'School administrator', 'Early years educator', 'Sports coach'].map((label, i) => skill(`FILLER_${i}`, label, true)),
                        ],
                    },
                ],
            },
            {
                __typename: 'TaxonomyArea',
                code: 'COMMUNITY_AREA',
                label: 'Community and faith',
                interest: true,
                sectors: [
                    {
                        __typename: 'TaxonomySector',
                        code: 'MINISTRY',
                        label: 'Ministry',
                        interest: true,
                        names: names('Ministry'),
                        skills: [skill('TEACHER', 'Teacher', false), skill('YOUTH_WORKER', 'Youth worker', true)],
                    },
                ],
            },
        ],
        interestChips: [],
    },
};

const hit = (skillCode: string, sectorCode: string, home: boolean, label: string, matchedName: string | null = null) => ({
    __typename: 'TaxonomySkillHit',
    skillCode,
    sectorCode,
    home,
    label,
    matchedName,
});

function overrides(addSkills: Array<Record<string, unknown>>) {
    return {
        ProfileTaxonomy: TAXONOMY,
        SearchTaxonomySkills: (v: Record<string, unknown>) => ({
            searchTaxonomySkills: String(v.query ?? '').toLowerCase().startsWith('teach')
                ? [hit('TEACHER', 'SCHOOLS', true, 'Teacher'), hit('TEACHER', 'MINISTRY', false, 'Teacher', 'Lehrer')]
                : [],
        }),
        GetMySkills: { getUserSkills: { __typename: 'GetUserSkillsResponse', success: true, message: null, skills: [] } },
        GetMyWorkExperience: { getUserWorkExperience: { __typename: 'WorkExperienceResponse', success: true, message: null, workExperience: [] } },
        AddSkills: (v: Record<string, unknown>) => {
            addSkills.push(v);
            return { addSkills: { __typename: 'AddSkillsResponse', success: true, message: null, skills: [] } };
        },
    };
}

async function noSideways(page: Page) {
    const { scroll, inner } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
    expect(scroll).toBeLessThanOrEqual(inner + 1);
}

async function insideViewport(page: Page, selector: ReturnType<Page['locator']>, width: number) {
    const box = (await selector.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
}

for (const width of [360, 768, 1280]) {
    test(`skill picker at ${width}px: search per sector, saved under the picked sector, browse + filter, no overflow, no codes`, async () => {
        const sent: Array<Record<string, unknown>> = [];
        const { page, errors } = await open(browser, '/profile?tab=about', overrides(sent) as never, { width, height: 900 });

        // Skills live on the About tab's "Work experience" sub-tab.
        await page.getByText('Work experience', { exact: true }).filter({ visible: true }).first().click();
        await page.getByRole('button', { name: /add skill/i }).first().click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();

        // Server search: the same skill once per sector it is listed in, with the matched other-language name.
        const search = dialog.getByRole('combobox', { name: 'Search skills' });
        await search.fill('teach');
        // Only the results list: the proficiency <select> has options of its own.
        const options = dialog.getByRole('listbox', { name: 'Search skills' }).getByRole('option');
        await expect(options).toHaveCount(2);
        await expect(options.nth(0)).toContainText('Teacher');
        await expect(options.nth(0)).toContainText('Schools and early learning');
        await expect(options.nth(1)).toContainText('Ministry');
        await expect(options.nth(1)).toContainText('also known as “Lehrer”');
        await options.nth(1).click();
        await expect(dialog.getByText('Skills to add')).toBeVisible();

        // Browse a sector, then filter its list by the shown label.
        await dialog.getByRole('combobox', { name: 'Area' }).selectOption({ label: 'Education' });
        await dialog.getByRole('combobox', { name: 'Sector' }).selectOption({ label: 'Schools and early learning with a long sector name' });
        await expect(dialog.getByText('Special educational needs coordinator')).toBeVisible();
        await dialog.getByRole('textbox', { name: /Filter the skills in/ }).fill('tut');
        await expect(dialog.getByText('Private tutor')).toBeVisible();
        await expect(dialog.getByText('Special educational needs coordinator')).toHaveCount(0);

        await noSideways(page);
        await insideViewport(page, dialog, width);
        const text = await dialog.innerText();
        expect(text).not.toMatch(UUID);
        expect(text).not.toMatch(/\b(TEACHER|SCHOOLS|MINISTRY|EDUCATION_AREA)\b/);
        await page.screenshot({ path: `test-results/taxonomy-picker-${width}.png`, fullPage: false });

        // Saved as the code, under the sector it was picked from (Ministry, not its home sector).
        await dialog.getByRole('button', { name: /^add skill/i }).click();
        await expect.poll(() => sent.length).toBe(1);
        expect(sent[0]).toEqual({ input: { skills: [{ skillName: 'TEACHER', proficiencyLevel: 'intermediate', sectorCode: 'MINISTRY' }] } });
        expect(errors).toEqual([]);
        await page.context().close();
    });
}

for (const width of [360, 1280]) {
    test(`About page at ${width}px carries the ESCO credit, linked, without overflow`, async () => {
        const context = await browser.newContext({ baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3111', viewport: { width, height: 900 } });
        await context.route((url) => !['localhost', '127.0.0.1'].includes(url.hostname), (route) => route.abort());
        const page = await context.newPage();
        await page.goto('/en/about', { waitUntil: 'load' });
        const credit = page.getByRole('link', { name: 'This service uses the ESCO classification of the European Commission.' });
        await expect(credit).toBeVisible({ timeout: 90_000 });
        await expect(credit).toHaveAttribute('href', 'https://ec.europa.eu/esco');
        await expect(page.getByText('Occupation names are adapted from ESCO v1.2.1.')).toBeVisible();
        await noSideways(page);
        await context.close();
    });
}
