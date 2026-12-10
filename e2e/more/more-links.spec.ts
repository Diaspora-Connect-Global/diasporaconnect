/**
 * The More page (design V4, 2026-12-09) and Discover v1 offer only REAL destinations,
 * and "Your stuff" shows only what the viewer really has going on.
 *
 * Part 1 (no browser): every href in the More data is a page that exists
 * (`isKnownAppPath`, itself pinned to the route tree by
 * e2e/notifications/notification-path.spec.ts), in the order the owner asked for.
 * Part 2 drives the real `/en/more` route with a seeded session and an in-memory
 * GraphQL double: an empty account sees no "Your stuff" at all; an account with
 * things going on sees exactly those rows; the rail shows the profile page's trust
 * badge, wraps long names, and offers verification only when it is missing; the
 * phone layout never scrolls sideways.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { openBrowser } from '../support/browser';
import { fakeGraphql, ME, ME_PROFILE, seedSession, SHELL_OVERRIDES, wireNetwork } from '../support/fakeSession';
import {
    EXPLORE_FEATURED,
    EXPLORE_PLACES,
    MORE_ACCOUNT_LINKS,
    MORE_RAIL_LINKS,
    START_LINKS,
    STUFF_LINKS,
    STUFF_ORDER,
} from '../../src/components/more/moreLinks';
import { isKnownAppPath } from '../../src/lib/appRoutes';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

test.describe('More data', () => {
    const hrefs = new Set([
        ...EXPLORE_FEATURED.map((i) => i.href),
        ...EXPLORE_PLACES.map((i) => i.href),
        ...Object.values(STUFF_LINKS),
        ...START_LINKS.map((i) => i.href),
        ...MORE_RAIL_LINKS.map((l) => l.href),
        ...Object.values(MORE_ACCOUNT_LINKS),
    ]);
    for (const href of hrefs) test(`${href} is a real page`, () => expect(isKnownAppPath(href)).toBe(true));

    test('Explore lists the three sections, then Communities, Associations, Circles, Groups, People', () => {
        expect(EXPLORE_FEATURED.map((i) => i.key)).toEqual(['opportunities', 'events', 'marketplace']);
        expect(EXPLORE_PLACES.map((i) => i.key)).toEqual(['communities', 'associations', 'circles', 'groups', 'people']);
    });

    test('every "Your stuff" row has a destination and a place in the order, once', () => {
        expect(new Set(STUFF_ORDER).size).toBe(STUFF_ORDER.length);
        expect([...STUFF_ORDER].sort()).toEqual(Object.keys(STUFF_LINKS).sort());
    });
});

let browser: Browser;
test.beforeAll(async () => {
    browser = await openBrowser();
});
test.afterAll(async () => {
    await browser?.close();
});

/** The profile page's badge rule: a trust score of 72 is the "reliable" tier. */
const TRUSTED_PROFILE = { ...ME_PROFILE, trustScore: 72 };
const profileOverride = (profile: Record<string, unknown>) => ({
    GetMyProfile: { getProfile: { __typename: 'ProfileResponse', success: true, message: 'ok', profile } },
});

async function open(path: string, overrides: Record<string, unknown> = {}, viewport = { width: 1280, height: 800 }): Promise<Page> {
    const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport });
    await seedSession(context);
    await wireNetwork(context, fakeGraphql({ ...SHELL_OVERRIDES, ...overrides }));
    const page = await context.newPage();
    await page.goto(path, { waitUntil: 'load' });
    return page;
}

/** Path + query of every link inside `scope` (a selector, or a comma-separated list of them). */
async function linkPaths(page: Page, scope: string): Promise<string[]> {
    const selector = scope
        .split(',')
        .map((s) => `${s.trim()} a[href]`)
        .join(', ');
    return page.locator(selector).evaluateAll((els) =>
        els.map((a) => {
            const u = new URL((a as HTMLAnchorElement).href);
            return u.pathname + u.search;
        }),
    );
}

const VENDOR_ID = '00000000-0000-4000-8000-0000000000b1';
const PRODUCT_ID = '00000000-0000-4000-8000-0000000000c1';

const order = (id: string, status: string) => ({
    __typename: 'MarketplaceOrderType',
    id,
    buyer_id: ME,
    vendor_id: VENDOR_ID,
    status,
    items: [{ __typename: 'OrderItemType', product_id: PRODUCT_ID, quantity: 1, price: 2500, currency: 'GHS' }],
    total_amount: 2500,
    currency: 'GHS',
    shipping_address: null,
    notes: null,
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-05T10:00:00.000Z',
});

const MY_VENDOR = {
    __typename: 'VendorDTO',
    id: VENDOR_ID,
    userId: ME,
    displayName: 'Ama’s Kente House',
    description: null,
    type: 'INDIVIDUAL',
    status: 'VERIFIED',
    logoUrl: null,
    rating: 0,
    completedOrders: 0,
    capabilities: [],
    payoutAccounts: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ownerTrustScore: null,
    ownerTrustTier: null,
};

const ORG_APPLICATION = {
    __typename: 'OrgApplicationView',
    reference: 'APP-2026-0001',
    kind: 'COMMUNITY',
    status: 'UNDER_REVIEW',
    name: 'Ghana Union Hamburg',
    country: 'DE',
    city: 'Hamburg',
    description: null,
    publicLink: null,
    contactName: 'Ama Mensah',
    contactRole: null,
    contactPhone: null,
    contactEmail: null,
    requestVerifiedBadge: false,
    submittedAt: '2026-12-02T10:00:00.000Z',
    decidedAt: null,
    decisionNote: null,
    documents: [],
    createdEntity: null,
    verifiedBadgeGranted: false,
    canEdit: false,
    canWithdraw: true,
};

/** An account with an order to confirm, a shop with new orders and an organisation application under review. */
const BUSY_OVERRIDES = {
    MyOrders: {
        myOrders: { __typename: 'OrderListResponse', success: true, orders: [order('00000000-0000-4000-8000-0000000000d1', 'DELIVERED')], total: 1, page: 1, limit: 20 },
    },
    MoreOrdersToConfirm: { myOrders: { __typename: 'OrderListResponse', total: 1 } },
    GetMyVendor: { getMyVendor: MY_VENDOR },
    MoreShopNewOrders: { listVendorOrders: { __typename: 'VendorOrderList', totalCount: 2 } },
    MyOrgApplications: { myOrgApplications: [ORG_APPLICATION] },
};

test.describe('More page', () => {
    test('an account with nothing going on: Explore and Start something, no "Your stuff"', async () => {
        const page = await open('/en/more');
        await expect(page.getByRole('heading', { level: 1, name: 'Everything you need, all in one place.' })).toBeVisible({ timeout: 90_000 });
        await expect(page.getByRole('heading', { level: 2, name: 'Explore DiaspoPlug' })).toBeVisible();

        for (const key of ['opportunities', 'events', 'marketplace']) await expect(page.getByTestId(`more-featured-${key}`)).toBeVisible();
        for (const key of ['communities', 'associations', 'circles', 'groups', 'people']) await expect(page.getByTestId(`more-place-${key}`)).toBeVisible();
        await expect(page.getByTestId('more-place-associations')).toHaveAttribute('href', '/en/association');

        // Nothing to show means no section at all, not an empty one.
        await expect(page.getByTestId('more-start-sell')).toBeVisible();
        await expect(page.getByTestId('more-section-your-stuff')).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'Your stuff' })).toHaveCount(0);
        await expect(page.getByTestId('more-start-organise')).toBeVisible();

        const paths = await linkPaths(page, '[data-testid^="more-section-"], [data-testid="more-rail"]');
        expect(paths.length).toBeGreaterThan(10);
        for (const p of paths) expect(isKnownAppPath(p), p).toBe(true);
        expect(await page.getByTestId('more-page').innerText()).not.toMatch(UUID);
        await page.context().close();
    });

    test('an account with things going on sees exactly those rows; Start something goes once done', async () => {
        const page = await open('/en/more', BUSY_OVERRIDES);
        const stuff = page.getByTestId('more-section-your-stuff');
        await expect(stuff).toBeVisible({ timeout: 90_000 });

        await expect(stuff.getByTestId('more-stuff-orders')).toHaveAttribute('href', '/en/orders');
        await expect(stuff.getByTestId('more-stuff-orders')).toContainText('1 to confirm');
        await expect(stuff.getByTestId('more-stuff-shop')).toContainText('Ama’s Kente House');
        await expect(stuff.getByTestId('more-stuff-shop')).toContainText('2 new orders');
        await expect(stuff.getByTestId('more-stuff-orgApplication')).toContainText('Ghana Union Hamburg');
        await expect(stuff.getByTestId('more-stuff-orgApplication')).toContainText('Being reviewed');
        // Rows with no data behind them stay out.
        for (const absent of ['applications', 'posted', 'tickets', 'hosting', 'requests', 'invitations', 'saved', 'wallet']) {
            await expect(stuff.getByTestId(`more-stuff-${absent}`)).toHaveCount(0);
        }
        // Already sells and already applied: nothing left to start.
        await expect(page.getByTestId('more-section-start')).toHaveCount(0);
        expect(await stuff.innerText()).not.toMatch(UUID);
        await page.context().close();
    });

    test('the rail: name with the trust badge, network, settings and a confirmed sign-out', async () => {
        const page = await open('/en/more', profileOverride(TRUSTED_PROFILE));
        const rail = page.getByTestId('more-rail');
        await expect(rail.getByTestId('more-rail-name')).toHaveText(/Ama Mensah/, { timeout: 90_000 });
        // The same seal as the profile page, in the tier's colour.
        const badge = rail.getByTestId('more-rail-verified');
        await expect(badge).toBeVisible();
        await expect(badge).toHaveAttribute('data-tier', 'reliable');
        await expect(badge.locator('path')).toHaveAttribute('fill', '#EEA0A6');
        // A seal, not a pill: its name is only for screen readers.
        const label = rail.getByText('Trust badge: Reliable', { exact: true });
        await expect(label).toHaveClass(/(^|\s)sr-only(\s|$)/);
        await expect(rail.getByText('Member since 2024')).toBeVisible();
        await expect(rail.getByTestId('more-rail-network')).toContainText('Find people to connect with');
        await expect(rail.getByTestId('more-rail-network')).toHaveAttribute('href', '/en/friends');
        await expect(rail.getByTestId('more-rail-verify')).toHaveCount(0); // already verified
        await expect(rail.getByTestId('more-rail-settings')).toHaveAttribute('href', '/en/settings');

        await rail.getByTestId('more-rail-sign-out').click();
        const dialog = page.getByRole('dialog', { name: 'Sign out?' });
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: 'Cancel' }).click();
        await expect(dialog).toHaveCount(0);
        await expect(page).toHaveURL(/\/en\/more/);
        expect(await rail.innerText()).not.toMatch(UUID);
        await page.context().close();
    });

    test('no trust tier and not verified yet: no badge, and the optional "Get verified" row', async () => {
        const page = await open('/en/more', profileOverride({ ...ME_PROFILE, trustScore: null, verificationStatus: 'unverified', connectionCount: 12 }));
        const rail = page.getByTestId('more-rail');
        await expect(rail.getByTestId('more-rail-verify')).toBeVisible({ timeout: 90_000 });
        await expect(rail.getByTestId('more-rail-verify')).toHaveAttribute('href', '/en/verifykyc');
        await expect(rail.getByTestId('more-rail-verify')).toContainText('Optional. Adds a trust badge.');
        await expect(rail.getByTestId('more-rail-verified')).toHaveCount(0);
        await expect(rail.getByTestId('more-rail-network')).toContainText('12 connections');
        await page.context().close();
    });

    test('identity verified but a trust score under 20: no badge (as on the profile page), and no offer to verify again', async () => {
        const page = await open('/en/more', profileOverride({ ...ME_PROFILE, trustScore: 12, verificationStatus: 'verified' }));
        const rail = page.getByTestId('more-rail');
        await expect(rail.getByTestId('more-rail-name')).toHaveText(/Ama Mensah/, { timeout: 90_000 });
        await expect(rail.getByTestId('more-rail-settings')).toBeVisible();
        await expect(rail.getByTestId('more-rail-verified')).toHaveCount(0);
        await expect(rail.getByTestId('more-rail-verify')).toHaveCount(0);
        await page.context().close();
    });

    test('phone: a very long name wraps with the badge on its last line, nothing scrolls sideways, body text ≥ 14px', async () => {
        const page = await open(
            '/en/more',
            {
                ...BUSY_OVERRIDES,
                GetMyProfile: {
                    getProfile: {
                        __typename: 'ProfileResponse',
                        success: true,
                        message: 'ok',
                        profile: { ...TRUSTED_PROFILE, firstName: 'Oluwaseyifunmilayo Chiamaka', lastName: 'Featherstonehaugh-Wolfeschlegelsteinhausen' },
                    },
                },
            },
            { width: 360, height: 740 },
        );
        const name = page.getByTestId('more-rail-name');
        await expect(name).toContainText('Wolfeschlegelsteinhausen', { timeout: 90_000 });
        await name.scrollIntoViewIfNeeded();
        const badge = page.getByTestId('more-rail-verified');
        await expect(badge).toBeVisible();
        const nameBox = (await name.boundingBox())!;
        const badgeBox = (await badge.boundingBox())!;
        // The badge sits inside the name block, on its last line, whole (never cut off).
        expect(badgeBox.x + badgeBox.width).toBeLessThanOrEqual(nameBox.x + nameBox.width + 1);
        expect(badgeBox.y + badgeBox.height).toBeGreaterThan(nameBox.y + nameBox.height - 30);

        const size = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
        expect(size.sw).toBeLessThanOrEqual(size.iw);

        const smallest = await page.evaluate(() => {
            const sel = '[data-testid^="more-place-"] span, [data-testid^="more-stuff-"] span, [data-testid^="more-featured-"] span';
            return Math.min(
                ...[...document.querySelectorAll(sel)]
                    .filter((el) => el.children.length === 0 && (el.textContent ?? '').trim().length > 0 && !/rounded-full/.test((el as HTMLElement).className))
                    .map((el) => parseFloat(getComputedStyle(el).fontSize)),
            );
        });
        expect(smallest).toBeGreaterThanOrEqual(14);
        await page.context().close();
    });
});

test.describe('Discover v1', () => {
    test('search goes to /search?q=…, an empty search stays put', async () => {
        const page = await open('/en/discover');
        const box = page.getByRole('searchbox', { name: 'Search DiaspoPlug' });
        await expect(box).toBeVisible({ timeout: 90_000 });

        await page.getByRole('search').getByRole('button', { name: 'Search', exact: true }).click(); // the header has its own Search button
        await expect(page).toHaveURL(/\/en\/discover$/);
        await expect(box).toBeFocused();

        await box.fill('accra tech');
        await box.press('Enter');
        await expect(page).toHaveURL(/\/en\/search\?q=accra%20tech$/, { timeout: 90_000 });
        await page.context().close();
    });
});
