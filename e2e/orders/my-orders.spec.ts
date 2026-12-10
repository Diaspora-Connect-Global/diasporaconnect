/**
 * `/orders` — the buyer's marketplace orders (More page "My orders", 2026-12-09).
 *
 * Driven against the real route with a seeded session and an in-memory GraphQL double:
 * names instead of ids, totals from integer minor units, confirm-received only on
 * SHIPPED/DELIVERED (SHIPPED is marked delivered first, then completed, which releases
 * the payment), a refused confirm changes nothing, cancel only on an unpaid order,
 * server-side filters, and the phone layout.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { openBrowser } from '../support/browser';
import { fakeGraphql, ME, seedSession, SHELL_OVERRIDES, wireNetwork } from '../support/fakeSession';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const VENDOR_ID = '00000000-0000-4000-8000-0000000000b1';
const PRODUCT_ID = '00000000-0000-4000-8000-0000000000c1';
const ORDER_DELIVERED = '00000000-0000-4000-8000-0000000000d1';
const ORDER_SHIPPED = '00000000-0000-4000-8000-0000000000d2';
const ORDER_UNPAID = '00000000-0000-4000-8000-0000000000d3';

const order = (id: string, status: string, over: Record<string, unknown> = {}) => ({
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
    // Payment fields the page asks for (MyOrdersCommerce). These are platform orders: paid
    // unless still CREATED, with no pre-order terms.
    order_number: null,
    payment_method: 'PLATFORM',
    payment_status: status === 'CREATED' ? 'UNPAID' : 'PAID',
    fulfillment_status: null,
    amount_paid_minor: status === 'CREATED' ? 0 : 2500,
    outstanding_minor: status === 'CREATED' ? 2500 : 0,
    order_kind: 'STANDARD',
    price_tier: null,
    preorder_product_id: null,
    deposit_due_minor: null,
    balance_due_at: null,
    preorder_converted_at: null,
    payment_terms: null,
    tracking: null,
    cancellation_reason: null,
    ...over,
});

const list = (orders: unknown[]) => ({ myOrders: { __typename: 'OrderListResponse', success: true, orders, total: orders.length, page: 1, limit: 10 } });
const result = (field: string, id: string, status: string) => ({ [field]: { __typename: 'OrderResponse', success: true, message: null, order: order(id, status) } });

const BASE = {
    ...SHELL_OVERRIDES,
    MyOrdersCommerce: (v: Record<string, unknown>) =>
        v.status === 'DELIVERED'
            ? list([order(ORDER_DELIVERED, 'DELIVERED')])
            : list([
                  order(ORDER_DELIVERED, 'DELIVERED'),
                  order(ORDER_SHIPPED, 'SHIPPED', { items: [{ __typename: 'OrderItemType', product_id: PRODUCT_ID, quantity: 2, price: 2500, currency: 'GHS' }, { __typename: 'OrderItemType', product_id: '00000000-0000-4000-8000-0000000000c2', quantity: 1, price: 1000, currency: 'GHS' }], total_amount: 6000 }),
                  order(ORDER_UNPAID, 'CREATED'),
              ]),
    OrderItemProduct: { getProduct: { __typename: 'ProductResponse', success: true, product: { __typename: 'ProductType', id: PRODUCT_ID, title: 'Hand-woven kente stole', images: [] } } },
    OrderSeller: { getVendor: { __typename: 'VendorDTO', id: VENDOR_ID, displayName: 'Ama’s Kente House' } },
    CompleteMarketplaceOrder: (v: Record<string, unknown>) => result('completeMarketplaceOrder', String(v.order_id), 'COMPLETED'),
    ConfirmOrderDelivery: (v: Record<string, unknown>) => result('confirmOrderDelivery', String(v.order_id), 'DELIVERED'),
    CancelMarketplaceOrder: (v: Record<string, unknown>) => result('cancelMarketplaceOrder', String(v.order_id), 'CANCELLED'),
};

let browser: Browser;
test.beforeAll(async () => {
    browser = await openBrowser();
});
test.afterAll(async () => {
    await browser?.close();
});

async function open(overrides: Record<string, unknown> = {}, viewport = { width: 1280, height: 800 }) {
    const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport });
    await seedSession(context);
    const graphql = fakeGraphql({ ...BASE, ...overrides } as never);
    await wireNetwork(context, graphql);
    const page = await context.newPage();
    await page.goto('/en/orders', { waitUntil: 'load' });
    return { page, graphql };
}

const card = (page: Page, status: string) => page.locator(`[data-testid="my-order"][data-status="${status}"]`);

test('orders show names, totals and status in words; actions only where the buyer can act; no ids', async () => {
    const { page } = await open();
    await expect(page.getByRole('heading', { level: 1, name: 'My orders' })).toBeVisible({ timeout: 90_000 });
    const delivered = card(page, 'DELIVERED');
    await expect(delivered).toContainText('Hand-woven kente stole');
    await expect(delivered).toContainText('From Ama’s Kente House');
    await expect(delivered).toContainText('25.00');
    await expect(delivered).toContainText('Delivered');
    await expect(delivered.getByTestId('my-order-confirm')).toBeVisible();
    await expect(delivered.getByTestId('my-order-cancel')).toHaveCount(0);

    const shipped = card(page, 'SHIPPED');
    await expect(shipped).toContainText('× 2');
    await expect(shipped).toContainText('+1 more item');
    await expect(shipped).toContainText('60.00');
    await expect(shipped.getByTestId('my-order-confirm')).toBeVisible();

    const unpaid = card(page, 'CREATED');
    await expect(unpaid).toContainText('Not paid yet');
    await expect(unpaid.getByTestId('my-order-confirm')).toHaveCount(0);
    await expect(unpaid.getByTestId('my-order-cancel')).toBeVisible();

    expect(await page.getByTestId('my-orders-page').innerText()).not.toMatch(UUID);
    await page.context().close();
});

test('confirming a delivered order asks first, then completes it (releasing the payment)', async () => {
    const { page, graphql } = await open();
    const delivered = card(page, 'DELIVERED');
    await delivered.getByTestId('my-order-confirm').click({ timeout: 90_000 });
    const dialog = page.getByRole('dialog', { name: 'Did you receive your order?' });
    await expect(dialog).toContainText('releases your payment to the seller');
    // "Not yet" sends nothing.
    await dialog.getByRole('button', { name: 'Not yet' }).click();
    expect(graphql.calls.some((c) => c.name === 'CompleteMarketplaceOrder')).toBe(false);

    await delivered.getByTestId('my-order-confirm').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Yes, I received it' }).click();
    await expect.poll(() => graphql.calls.find((c) => c.name === 'CompleteMarketplaceOrder')?.variables).toEqual({ order_id: ORDER_DELIVERED });
    expect(graphql.calls.some((c) => c.name === 'ConfirmOrderDelivery')).toBe(false);
    await expect(page.getByText('Order completed. Your payment has gone to the seller.')).toBeVisible();
    await expect(page.locator(`[data-testid="my-order"][data-status="COMPLETED"]`)).toContainText('Completed');
    await page.context().close();
});

test('a shipped order is marked delivered, then completed', async () => {
    const { page, graphql } = await open();
    await card(page, 'SHIPPED').getByTestId('my-order-confirm').click({ timeout: 90_000 });
    await page.getByRole('dialog').getByRole('button', { name: 'Yes, I received it' }).click();
    await expect.poll(() => graphql.calls.filter((c) => c.name === 'ConfirmOrderDelivery' || c.name === 'CompleteMarketplaceOrder').map((c) => c.name)).toEqual([
        'ConfirmOrderDelivery',
        'CompleteMarketplaceOrder',
    ]);
    expect(graphql.calls.find((c) => c.name === 'CompleteMarketplaceOrder')?.variables).toEqual({ order_id: ORDER_SHIPPED });
    await page.context().close();
});

test('a refused confirm says so and changes nothing', async () => {
    const { page } = await open({ CompleteMarketplaceOrder: { __errors: [{ message: 'Order cannot be completed', code: 'FAILED_PRECONDITION' }] } });
    await card(page, 'DELIVERED').getByTestId('my-order-confirm').click({ timeout: 90_000 });
    await page.getByRole('dialog').getByRole('button', { name: 'Yes, I received it' }).click();
    await expect(page.getByText('We couldn’t confirm this order. Please try again.')).toBeVisible();
    await expect(card(page, 'DELIVERED')).toBeVisible();
    await expect(page).toHaveURL(/\/en\/orders/); // still signed in, still here
    await page.context().close();
});

test('an unpaid order can be cancelled, after a confirmation', async () => {
    const { page, graphql } = await open();
    await card(page, 'CREATED').getByTestId('my-order-cancel').click({ timeout: 90_000 });
    const dialog = page.getByRole('dialog', { name: 'Cancel this order?' });
    await dialog.getByRole('button', { name: 'Cancel order' }).click();
    await expect.poll(() => graphql.calls.find((c) => c.name === 'CancelMarketplaceOrder')?.variables).toEqual({ order_id: ORDER_UNPAID });
    await expect(page.getByText('Order cancelled.')).toBeVisible();
    await page.context().close();
});

test('"To confirm" asks the server for delivered orders only', async () => {
    const { page, graphql } = await open();
    await page.getByTestId('my-orders-filter-toConfirm').click({ timeout: 90_000 });
    await expect.poll(() => graphql.calls.some((c) => c.name === 'MyOrdersCommerce' && c.variables.status === 'DELIVERED')).toBe(true);
    await expect(page.getByTestId('my-order')).toHaveCount(1);
    await expect(page.getByTestId('my-orders-filter-toConfirm')).toHaveAttribute('aria-pressed', 'true');
    await page.context().close();
});

test('"Unpaid" asks the server for unpaid orders only', async () => {
    const { page, graphql } = await open();
    await page.getByTestId('my-orders-payfilter-UNPAID').click({ timeout: 90_000 });
    await expect.poll(() => graphql.calls.some((c) => c.name === 'MyOrdersCommerce' && c.variables.payment_status === 'UNPAID')).toBe(true);
    await expect(page.getByTestId('my-orders-payfilter-UNPAID')).toHaveAttribute('aria-pressed', 'true');
    await page.context().close();
});

test('no orders: an empty state that points to the marketplace', async () => {
    const { page } = await open({ MyOrdersCommerce: list([]) });
    await expect(page.getByText('No orders yet')).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole('link', { name: 'Browse the marketplace' })).toHaveAttribute('href', '/en/marketplace');
    await page.context().close();
});

test('phone: no sideways scroll, readable text', async () => {
    const { page } = await open({}, { width: 360, height: 740 });
    await expect(card(page, 'DELIVERED')).toBeVisible({ timeout: 90_000 });
    const size = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    expect(size.sw).toBeLessThanOrEqual(size.iw);
    const smallest = await page.evaluate(() =>
        Math.min(
            ...[...document.querySelectorAll('[data-testid="my-order"] h2, [data-testid="my-order"] p')].map((el) => parseFloat(getComputedStyle(el).fontSize)),
        ),
    );
    expect(smallest).toBeGreaterThanOrEqual(14);
    await page.context().close();
});
