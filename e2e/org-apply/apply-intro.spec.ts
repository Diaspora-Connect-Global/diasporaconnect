/**
 * `/apply` for signed-out visitors, and the public header's Sign in / Sign up: both remember the page
 * they were clicked on (with its query string), so sign-in or sign-up lands back there instead of on
 * the home feed. The header is shared by every public page, so an event page is checked too.
 * Mocked GraphQL, no backend.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { openBrowser } from '../support/browser';
import { fakeGraphql, wireNetwork } from '../support/fakeSession';

test.setTimeout(300_000);

const KEY = 'diaspoplug:post-signin-redirect';

let browser: Browser;
test.beforeAll(async () => {
    browser = await openBrowser();
});
test.afterAll(async () => {
    await browser?.close();
});

async function open(path: string, width = 1280) {
    const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width, height: 900 } });
    await context.addInitScript(() => localStorage.setItem('privacy_policy_accepted', 'true'));
    await wireNetwork(context, fakeGraphql());
    const page = await context.newPage();
    await page.goto(path, { waitUntil: 'load' });
    return { context, page };
}

const saved = (page: Page) => page.evaluate((k) => sessionStorage.getItem(k), KEY);
const header = (page: Page) => page.getByRole('banner');

test('signed out: /apply explains applying, and its own buttons return to /apply', async () => {
    const { context, page } = await open('/en/apply');
    const intro = page.getByTestId('org-apply-intro');
    await expect(intro.getByRole('heading', { level: 1, name: 'Start a community or association' })).toBeVisible();
    await expect(intro.getByRole('heading', { name: 'Which one fits your group?' })).toBeVisible();
    await expect(intro.getByRole('heading', { name: 'How it works' })).toBeVisible();
    await expect(intro.getByRole('heading', { name: 'Have these ready' })).toBeVisible();
    await intro.getByRole('link', { name: 'Create an account' }).first().click();
    await page.waitForURL(/\/en\/signup/);
    expect(await saved(page)).toBe('/apply');
    await context.close();
});

test('header Sign in on /apply remembers /apply', async () => {
    const { context, page } = await open('/en/apply');
    await page.getByTestId('org-apply-intro').waitFor();
    await header(page).getByRole('link', { name: 'Sign in' }).click();
    await page.waitForURL(/\/en\/signin/);
    expect(await saved(page)).toBe('/apply');
    await context.close();
});

test('header Sign up keeps the query string (status page)', async () => {
    const { context, page } = await open('/en/apply/status?r=DP-APP-2026-0001');
    await header(page).getByRole('link', { name: 'Sign up' }).click();
    await page.waitForURL(/\/en\/signup/);
    expect(await saved(page)).toBe('/apply/status?r=DP-APP-2026-0001');
    await context.close();
});

test('header Sign in on another public page (an event) remembers that page', async () => {
    const id = '00000000-0000-4000-8000-00000000e001';
    const { context, page } = await open(`/en/events/${id}`);
    await header(page).getByRole('link', { name: 'Sign in' }).click();
    await page.waitForURL(/\/en\/signin/);
    expect(await saved(page)).toBe(`/events/${id}`);
    await context.close();
});

test('360px: the signed-out /apply page fits without horizontal scroll', async () => {
    const { context, page } = await open('/en/apply', 360);
    await page.getByTestId('org-apply-intro').waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await context.close();
});
