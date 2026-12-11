/**
 * The vendor workspace menu: a grouped sidebar from 1280px, and below that one
 * "current section" row that opens every section in a bottom sheet. Every
 * GraphQL answer is mocked (see vendorFixtures).
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { openBrowser } from '../support/browser';
import { openVendor, workspace } from './vendorFixtures';

const SLOW = { timeout: 90_000 };
const LAPTOP = { width: 1280, height: 640 };
const TABLET = { width: 1024, height: 768 };
const PHONE = { width: 360, height: 740 };
const ALL_BOTH = ['Overview', 'Orders', 'Products', 'Pre-orders', 'Services', 'Sales', 'Payouts', 'Payments', 'Verification', 'Business details'];

let browser: Browser;
test.beforeAll(async () => {
    browser = await openBrowser();
});
test.afterAll(async () => {
    await browser?.close();
});

const nav = (page: Page) => page.getByRole('navigation', { name: 'Seller dashboard sections' });
const picker = (page: Page) => page.getByTestId('vendor-section-picker');
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Seller dashboard' });
const pageOverflows = (page: Page) =>
    page.evaluate(() => [document.documentElement, document.querySelector('.h-app-inner')].some((el) => !!el && el.scrollWidth > el.clientWidth));

test.describe('laptop: grouped sidebar', () => {
    test('all ten sections in Shop / Money / Account, one current entry, no picker', async () => {
        const { page } = await openVendor(browser, '/vendors', workspace('BOTH'), LAPTOP);
        const menu = nav(page);
        await expect(menu.getByRole('link', { name: 'Overview' })).toBeVisible(SLOW);
        await expect(menu.getByRole('link')).toHaveText(ALL_BOTH);
        for (const label of ['Shop', 'Money', 'Account']) await expect(menu.getByText(label, { exact: true })).toBeVisible();
        await expect(menu.getByRole('list', { name: 'Money' }).getByRole('link')).toHaveText(['Sales', 'Payouts', 'Payments']);
        await expect(menu.locator('[aria-current]')).toHaveCount(1);
        await expect(menu.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
        await expect(picker(page)).toBeHidden();
        expect(await pageOverflows(page)).toBe(false);
        await page.context().close();
    });

    test('the current entry follows the page, and stays "true" inside a section', async () => {
        const { page } = await openVendor(browser, '/vendors/orders', workspace('BOTH'), LAPTOP);
        const menu = nav(page);
        await expect(menu.getByRole('link', { name: 'Orders', exact: true })).toHaveAttribute('aria-current', 'page', SLOW);
        await expect(menu.getByRole('link', { name: 'Overview', exact: true })).not.toHaveAttribute('aria-current', /.*/);
        await page.goto('/en/vendors/products/add-product');
        await expect(menu.getByRole('link', { name: 'Products', exact: true })).toHaveAttribute('aria-current', 'true', SLOW);
        await expect(menu.locator('[aria-current]')).toHaveCount(1);
        await page.context().close();
    });

    test('the sidebar stays in view while the screen scrolls', async () => {
        const { page } = await openVendor(browser, '/vendors', workspace('BOTH'), LAPTOP);
        const sidebar = page.getByTestId('vendor-sidebar');
        await expect(sidebar).toBeVisible(SLOW);
        const frame = page.getByTestId('vendor-frame');
        expect(await frame.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
        const before = (await sidebar.boundingBox())!.y;
        await frame.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
        await expect.poll(() => frame.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
        expect(Math.abs((await sidebar.boundingBox())!.y - before)).toBeLessThan(2);
        await page.context().close();
    });

    test('PRODUCTS vendor: Shop holds Products and Pre-orders, no Services', async () => {
        const { page } = await openVendor(browser, '/vendors', workspace('PRODUCTS'), LAPTOP);
        const shop = nav(page).getByRole('list', { name: 'Shop' });
        await expect(shop.getByRole('link')).toHaveText(['Orders', 'Products', 'Pre-orders'], SLOW);
        await page.context().close();
    });

    test('SERVICES vendor: Shop holds Services, no Products or Pre-orders', async () => {
        const { page } = await openVendor(browser, '/vendors', workspace('SERVICES'), LAPTOP);
        const shop = nav(page).getByRole('list', { name: 'Shop' });
        await expect(shop.getByRole('link')).toHaveText(['Orders', 'Services'], SLOW);
        await page.context().close();
    });
});

test.describe('below 1280px: section picker + sheet', () => {
    test('1024px uses the picker, not the sidebar', async () => {
        const { page } = await openVendor(browser, '/vendors/sales', workspace('BOTH'), TABLET);
        await expect(picker(page)).toContainText('Sales', SLOW);
        await expect(page.getByTestId('vendor-sidebar')).toBeHidden();
        expect(await pageOverflows(page)).toBe(false);
        await page.context().close();
    });

    test('phone: the row names the section; the sheet lists every section with a hint; picking one goes there and closes', async () => {
        const { page } = await openVendor(browser, '/vendors', workspace('BOTH'), PHONE);
        await expect(picker(page)).toContainText('Overview', SLOW);
        await expect(picker(page)).toContainText('All sections');
        await expect(page.getByTestId('vendor-sidebar')).toBeHidden();
        // Closed: no menu links on screen, so nothing hides off to the side.
        await expect(nav(page)).toHaveCount(0);
        expect(await pageOverflows(page)).toBe(false);

        await picker(page).click();
        const dialog = sheet(page);
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole('link')).toHaveCount(ALL_BOTH.length);
        await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
        await expect(dialog.getByRole('link', { name: /^Overview/ })).toHaveAttribute('aria-current', 'page');
        await expect(dialog.getByRole('link', { name: /^Payouts/ })).toContainText('Earnings and withdrawals');
        await expect(dialog.getByRole('link', { name: /^Payments/ })).toContainText('How customers can pay you');
        expect(await dialog.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(false);

        await dialog.getByRole('link', { name: /^Payouts/ }).click();
        await expect(page).toHaveURL(/\/en\/vendors\/payouts$/, SLOW);
        await expect(sheet(page)).toHaveCount(0);
        await expect(picker(page)).toContainText('Payouts');
        // Focus goes back to the row that opened the sheet.
        await expect(picker(page)).toBeFocused();
        await page.context().close();
    });

    test('Escape closes the sheet without navigating', async () => {
        const { page } = await openVendor(browser, '/vendors/orders', workspace('BOTH'), PHONE);
        await picker(page).click(SLOW);
        await expect(sheet(page)).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(sheet(page)).toHaveCount(0);
        await expect(page).toHaveURL(/\/en\/vendors\/orders$/);
        await expect(picker(page)).toBeFocused();
        await page.context().close();
    });

    test('French: Payouts and Payments no longer share a label', async () => {
        const { page } = await openVendor(browser, '/vendors', workspace('BOTH'), PHONE);
        await expect(picker(page)).toBeVisible(SLOW);
        await page.goto('/fr/vendors/payouts');
        await expect(picker(page)).toContainText('Versements', SLOW);
        await expect(page.getByRole('heading', { level: 1, name: 'Versements' })).toBeVisible();
        await picker(page).click();
        const dialog = page.getByRole('dialog', { name: 'Tableau de bord vendeur' });
        await expect(dialog.getByRole('link', { name: /^Versements/ })).toBeVisible();
        await expect(dialog.getByRole('link', { name: /^Paiements/ })).toBeVisible();
        // The sheet's close button is named in the page's language, not a fixed English "Close".
        await expect(dialog.getByRole('button', { name: 'Fermer', exact: true })).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0);
        await page.context().close();
    });
});
