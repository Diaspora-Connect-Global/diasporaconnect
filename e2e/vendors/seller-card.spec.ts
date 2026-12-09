/** What buyers see of a vendor on a product page: public business details, who runs it, what was verified. */
import { test, expect, type Browser } from '@playwright/test';
import { openBrowser } from '../support/browser';
import { UUID, open } from '../redesign/fixtures';

const SHOTS = '/private/tmp/claude-502/s/952855506742/scratchpad/web-shots';
const VENDOR_ID = '00000000-0000-4000-8000-0000000d0001';

let browser: Browser;
test.beforeAll(async () => {
    browser = await openBrowser();
});
test.afterAll(async () => {
    await browser?.close();
});

const PRODUCT = {
    __typename: 'Product', id: 'prod-1', vendor_id: VENDOR_ID, title: 'Kente cloth', description: 'Seller text.', price: 12345, currency: 'GHS',
    inventory_count: 5, product_type: 'PHYSICAL', shipping_profile_id: null, download_url: null, images: [], tags: ['fabric'], status: 'ACTIVE',
    created_at: '2026-10-01T08:00:00.000Z', updated_at: '2026-10-01T08:00:00.000Z',
};
const BASE = {
    SearchProducts: { searchProducts: { __typename: 'ProductList', success: true, products: [PRODUCT], total: 1, page: 1, limit: 20 } },
    SearchMarketplaceServices: { searchMarketplaceServices: { __typename: 'ServiceList', success: true, services: [], total: 0, page: 1, limit: 20 } },
    GetProduct: { getProduct: { __typename: 'ProductResponse', success: true, message: null, product: PRODUCT } },
    ProductReviews: { productReviews: { __typename: 'ProductReviewList', reviews: [], total: 0, average_rating: 0, has_more: false } },
};
const vendor = (over: Record<string, unknown> = {}) => ({
    __typename: 'Vendor', id: VENDOR_ID, displayName: 'Ama Crafts', description: 'Handmade baskets from Bolgatanga.', logoUrl: null,
    businessEmail: 'hello@amacrafts.example', businessPhone: '+233241234567', website: 'https://amacrafts.example',
    address: { __typename: 'VendorAddress', line1: '12 Market Road', line2: null, city: 'Accra', region: null, postalCode: null, country: 'GH' },
    owner: { __typename: 'VendorOwnerPublic', displayName: 'Ama Mensah', username: 'ama', avatarUrl: null },
    verifiedChecks: ['ID_VERIFIED', 'ADDRESS_VERIFIED', 'REGISTERED_BUSINESS'],
    ...over,
});

async function openDetail(over: Record<string, unknown>, viewport?: { width: number; height: number }) {
    const ctx = await open(browser, '/marketplace', { ...BASE, ...over }, viewport);
    await ctx.page.getByTestId('mp-card').first().click();
    return ctx;
}

test('full card: safe links, owner profile link, one text+icon badge per check, no ids', async () => {
    const { page } = await openDetail({ GetVendorPublicDetails: { getVendor: vendor() } });
    const card = page.getByTestId('seller-business-card');
    await expect(card).toBeVisible({ timeout: 90_000 });
    await expect(card).toContainText('Ama Crafts');
    await expect(card).toContainText('Handmade baskets from Bolgatanga.');
    await expect(card).toContainText('12 Market Road, Accra, Ghana');
    const site = card.getByRole('link', { name: /amacrafts\.example$|amacrafts\.example/ }).first();
    await expect(site).toHaveAttribute('href', 'https://amacrafts.example');
    await expect(site).toHaveAttribute('target', '_blank');
    await expect(site).toHaveAttribute('rel', 'noopener noreferrer nofollow');
    await expect(card.locator('a[href="mailto:hello@amacrafts.example"]')).toHaveCount(1);
    await expect(card.locator('a[href="tel:+233241234567"]')).toHaveCount(1);
    const owner = page.getByTestId('seller-owner');
    await expect(owner).toContainText('Run by');
    await expect(owner.getByRole('link', { name: 'Ama Mensah' })).toHaveAttribute('href', /\/@ama$/);
    const checks = page.getByTestId('seller-checks').getByRole('listitem');
    await expect(checks).toHaveCount(3);
    await expect(checks.nth(0)).toHaveText('ID verified');
    await expect(checks.nth(1)).toHaveText('Address verified');
    await expect(checks.nth(2)).toHaveText('Registered business');
    await expect(checks.first().locator('svg')).toHaveCount(1);
    expect(await page.locator('body').innerText()).not.toMatch(UUID);
    await page.screenshot({ path: `${SHOTS}/seller-card-desktop.png`, fullPage: true });
    await page.context().close();
});

test('no checks and no profile name link: plain owner name, no badges; unsafe website and phone are not linked', async () => {
    const { page } = await openDetail({
        GetVendorPublicDetails: { getVendor: vendor({ verifiedChecks: [], owner: { __typename: 'VendorOwnerPublic', displayName: 'Ama Mensah', username: null, avatarUrl: null }, website: 'javascript:alert(1)', businessPhone: 'call me' }) },
    });
    const card = page.getByTestId('seller-business-card');
    await expect(card).toBeVisible({ timeout: 90_000 });
    await expect(page.getByTestId('seller-checks')).toHaveCount(0);
    await expect(page.getByTestId('seller-owner')).toContainText('Ama Mensah');
    await expect(page.getByTestId('seller-owner').getByRole('link')).toHaveCount(0);
    await expect(card.locator('a[href^="javascript"]')).toHaveCount(0);
    await expect(card.locator('a[href^="tel:"]')).toHaveCount(0);
    await page.context().close();
});

test('owner null (deleted account): the card still draws, without a "Run by" line', async () => {
    const { page } = await openDetail({ GetVendorPublicDetails: { getVendor: vendor({ owner: null, verifiedChecks: ['ID_VERIFIED'] }) } });
    await expect(page.getByTestId('seller-business-card')).toBeVisible({ timeout: 90_000 });
    await expect(page.getByTestId('seller-owner')).toHaveCount(0);
    await expect(page.getByTestId('seller-checks').getByRole('listitem')).toHaveCount(1);
    await page.context().close();
});

test('a failed read draws no card and no toast; 360px fits', async () => {
    const bad = await openDetail({ GetVendorPublicDetails: { __errors: [{ message: 'Cannot query field "owner"', code: 'GRAPHQL_VALIDATION_FAILED' }] } });
    await expect(bad.page.getByRole('heading', { level: 1 })).toContainText('Kente cloth', { timeout: 90_000 });
    await expect(bad.page.getByTestId('seller-business-card')).toHaveCount(0);
    await expect(bad.page.locator('[data-sonner-toast]')).toHaveCount(0);
    await bad.page.context().close();

    const { page } = await openDetail({ GetVendorPublicDetails: { getVendor: vendor() } }, { width: 360, height: 740 });
    await expect(page.getByTestId('seller-business-card')).toBeVisible({ timeout: 90_000 });
    expect(await page.evaluate(() => [document.documentElement, document.querySelector('.h-app-inner')].some((el) => !!el && el.scrollWidth > el.clientWidth))).toBe(false);
    await page.getByTestId('seller-business-card').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/seller-card-360.png`, fullPage: true });
    await page.context().close();
});
