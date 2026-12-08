/**
 * The About tab's sub-tabs (Personal details / Work experience / Education) work with a keyboard:
 * they are reached with Tab (one tab stop), arrow keys / Home / End move between them, each panel is
 * labelled by its tab, and a mouse click still works. Checked as a row (phone) and as a column (desktop).
 * Run with a dev server:
 *   E2E_BASE_URL=http://localhost:3000 npx playwright test e2e/profile/about-subtabs-keyboard.spec.ts
 */
import { test, expect, type Browser, type Locator, type Page } from '@playwright/test';
import { openBrowser } from '../support/browser';
import { open } from '../redesign/fixtures';

let browser: Browser;
test.beforeAll(async () => {
    browser = await openBrowser();
});
test.afterAll(async () => {
    await browser?.close();
});

// Empty lists, so every panel renders for the signed-in user's own profile.
const PANELS = {
    GetMySkills: { getUserSkills: { __typename: 'GetUserSkillsResponse', success: true, message: null, skills: [] } },
    GetMyWorkExperience: { getUserWorkExperience: { __typename: 'WorkExperienceResponse', success: true, message: null, workExperience: [] } },
    GetMyEducation: { getUserEducation: { __typename: 'EducationResponse', success: true, message: null, education: [] } },
};

// Some layouts render the profile twice (one copy hidden per breakpoint): always take the visible one.
const visible = (l: Locator) => l.filter({ visible: true }).first();
const panel = (page: Page, name: string) => visible(page.getByRole('tabpanel', { name }));

for (const width of [360, 1280]) {
    test(`About sub-tabs work with the keyboard at ${width}px`, async () => {
        const { page, errors } = await open(browser, '/profile?tab=about', PANELS as never, { width, height: 900 });

        const list = visible(page.getByRole('tablist', { name: 'About' }));
        await expect(list.getByRole('tab')).toHaveCount(3);
        const personal = list.getByRole('tab', { name: 'Personal details' });
        const work = list.getByRole('tab', { name: 'Work experience' });
        const education = list.getByRole('tab', { name: 'Education' });

        // One tab stop: only the selected tab is in the Tab order.
        await expect(personal).toHaveAttribute('aria-selected', 'true');
        await expect(personal).toHaveAttribute('tabindex', '0');
        await expect(work).toHaveAttribute('tabindex', '-1');
        await expect(education).toHaveAttribute('tabindex', '-1');
        await expect(panel(page, 'Personal details')).toBeVisible();

        // Reached with Tab from the profile's main tab bar just above.
        await visible(page.getByRole('tab', { name: 'Socials' })).focus();
        await page.keyboard.press('Tab');
        await expect(personal).toBeFocused();

        // Arrow keys move focus and select; the panel follows.
        await page.keyboard.press('ArrowRight');
        await expect(work).toBeFocused();
        await expect(work).toHaveAttribute('aria-selected', 'true');
        await expect(work).toHaveAttribute('tabindex', '0');
        await expect(personal).toHaveAttribute('tabindex', '-1');
        await expect(visible(panel(page, 'Work experience').getByRole('button', { name: /add skill/i }))).toBeVisible();

        await page.keyboard.press('ArrowDown');
        await expect(education).toBeFocused();
        await expect(panel(page, 'Education')).toBeVisible();

        // Wraps at both ends; Home and End jump to the first and last tab.
        await page.keyboard.press('ArrowRight');
        await expect(personal).toBeFocused();
        await page.keyboard.press('ArrowLeft');
        await expect(education).toBeFocused();
        await page.keyboard.press('Home');
        await expect(personal).toBeFocused();
        await page.keyboard.press('End');
        await expect(education).toBeFocused();
        await expect(education).toHaveAttribute('aria-selected', 'true');

        // Tab leaves the tab list for the panel: one stop, not three.
        await page.keyboard.press('Tab');
        await expect(panel(page, 'Education')).toBeFocused();

        // The mouse still works.
        await work.click();
        await expect(work).toHaveAttribute('aria-selected', 'true');
        await expect(panel(page, 'Work experience')).toBeVisible();

        expect(errors).toEqual([]);
    });
}
