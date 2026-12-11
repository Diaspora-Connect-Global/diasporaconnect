/**
 * Vendor offering, verification documents and public business details.
 * The API in front of the dev server does not have these fields yet, so every
 * answer here is mocked; the specs assert what the pages SEND and SHOW.
 */
import { test, expect, type Browser } from '@playwright/test';
import { openBrowser } from '../support/browser';
import { UUID } from '../redesign/fixtures';
import { DOC_TYPES, business, doc, myVendor, openVendor, verification, workspace } from './vendorFixtures';

const SHOTS = '/private/tmp/claude-502/s/952855506742/scratchpad/web-shots';
const SLOW = { timeout: 90_000 };

let browser: Browser;
test.beforeAll(async () => {
    browser = await openBrowser();
});
test.afterAll(async () => {
    await browser?.close();
});

const nav = (page: import('@playwright/test').Page) => page.getByRole('navigation', { name: 'Seller dashboard sections' });
const overflow = (page: import('@playwright/test').Page) => page.evaluate(() => [document.documentElement, document.querySelector('.h-app-inner')].some((el) => !!el && el.scrollWidth > el.clientWidth));

// ---------------------------------------------------------------- registration

async function pastIntro(page: import('@playwright/test').Page) {
    await page.getByRole('button', { name: 'Skip' }).click();
    await page.getByRole('button', { name: 'Finish' }).click();
}

test.describe('registration', () => {
    test('Continue needs an offering AND the registered-business answer; both are sent with createVendor', async () => {
        const { page, graphql } = await openVendor(browser, '/becomeavendor', {
            CreateVendor: { createVendor: 'vendor-created' },
            ...workspace('BOTH', { MyVendorVerification: verification('NOT_STARTED', DOC_TYPES.map((t) => doc(t))) }),
        });
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible(SLOW);
        await pastIntro(page);
        const next = page.getByRole('button', { name: 'Continue' });
        await expect(next).toBeDisabled();
        await expect(page.getByRole('radio')).toHaveCount(5);
        await page.getByRole('radio', { name: /^Both/ }).check({ force: true });
        await expect(next).toBeDisabled();
        await page.getByRole('radio', { name: /Yes, my business is registered/ }).check({ force: true });
        await expect(next).toBeEnabled();
        await page.screenshot({ path: `${SHOTS}/register-step1-desktop.png` });
        await next.click();
        // The last step says which documents come next; nothing is uploaded here.
        await expect(page.getByRole('heading', { level: 2, name: 'Verify your business' })).toBeVisible();
        await expect(page.getByTestId('vendor-doc-list')).toContainText('Business registration (required for you)');
        await expect(page.locator('input[type="file"]')).toHaveCount(0);
        await page.getByRole('button', { name: 'Create my vendor account' }).click();
        await expect.poll(() => graphql.calls.filter((c) => c.name === 'CreateVendor').length, { timeout: 30_000 }).toBe(1);
        const call = graphql.calls.find((c) => c.name === 'CreateVendor')!;
        expect(call.variables).toEqual({ vendorType: 'BUSINESS', displayName: expect.any(String), description: expect.any(String), offering: 'BOTH' });
        // Straight to the verification page, with the "upload your documents" next step.
        await expect(page).toHaveURL(/\/vendors\/verification\?welcome=1/, SLOW);
        await expect(page.getByTestId('verification-welcome')).toContainText('upload your documents');
        await page.context().close();
    });

    test('services as an individual: SERVICES + INDIVIDUAL (the old products->BUSINESS mapping is gone)', async () => {
        const { page, graphql } = await openVendor(browser, '/becomeavendor', { CreateVendor: { createVendor: 'vendor-created' } });
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible(SLOW);
        await pastIntro(page);
        await page.getByRole('radio', { name: /^Provide services/ }).check({ force: true });
        await page.getByRole('radio', { name: /No, I sell as an individual/ }).check({ force: true });
        await page.getByRole('button', { name: 'Continue' }).click();
        await expect(page.getByTestId('vendor-doc-list')).toContainText('Business registration (optional for you)');
        await page.getByRole('button', { name: 'Create my vendor account' }).click();
        await expect.poll(() => graphql.calls.filter((c) => c.name === 'CreateVendor').length, { timeout: 30_000 }).toBe(1);
        expect(graphql.calls.find((c) => c.name === 'CreateVendor')!.variables).toMatchObject({ vendorType: 'INDIVIDUAL', offering: 'SERVICES' });
        await page.context().close();
    });

    test('products as a registered business: PRODUCTS + BUSINESS; step 2 fits at 360px', async () => {
        const { page, graphql } = await openVendor(browser, '/becomeavendor', { CreateVendor: { createVendor: 'vendor-created' } }, { width: 360, height: 740 });
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible(SLOW);
        await pastIntro(page);
        await page.getByRole('radio', { name: /^Sell products/ }).check({ force: true });
        await page.getByRole('radio', { name: /Yes, my business is registered/ }).check({ force: true });
        expect(await overflow(page)).toBe(false);
        await page.screenshot({ path: `${SHOTS}/register-step1-360.png`, fullPage: true });
        await page.getByRole('button', { name: 'Continue' }).click();
        expect(await overflow(page)).toBe(false);
        await page.getByRole('button', { name: 'Create my vendor account' }).click();
        await expect.poll(() => graphql.calls.filter((c) => c.name === 'CreateVendor').length, { timeout: 30_000 }).toBe(1);
        expect(graphql.calls.find((c) => c.name === 'CreateVendor')!.variables).toMatchObject({ vendorType: 'BUSINESS', offering: 'PRODUCTS' });
        await page.context().close();
    });

    test('status page reads the real offering (services-only gets the service call to action)', async () => {
        const { page } = await openVendor(browser, '/becomeavendor/status', workspace('SERVICES'));
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your vendor account is ready', SLOW);
        await expect(page.getByRole('heading', { level: 2, name: 'List your first service' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'List service' })).toHaveAttribute('href', /\/vendors\/services\/add$/);
        await expect(page.getByRole('link', { name: 'List product' })).toHaveCount(0);
        await page.context().close();
    });
});

// ---------------------------------------------------------------- workspace by offering

test.describe('workspace follows the offering', () => {
    test('PRODUCTS vendor: no Services tab, one Add product action, friendly panel on /vendors/services', async () => {
        const { page } = await openVendor(browser, '/vendors', workspace('PRODUCTS'));
        await expect(nav(page).getByRole('link', { name: 'Products' })).toBeVisible(SLOW);
        await expect(nav(page).getByRole('link', { name: 'Services' })).toHaveCount(0);
        await expect(nav(page).getByRole('link', { name: 'Verification' })).toBeVisible();
        await expect(nav(page).getByRole('link', { name: 'Business details' })).toBeVisible();
        const frame = page.getByTestId('vendor-frame');
        await expect(frame.getByRole('link', { name: 'Add product' }).first()).toBeVisible();
        await expect(frame.getByRole('link', { name: 'Add service' })).toHaveCount(0);

        await page.goto('/en/vendors/services');
        const guard = page.getByTestId('vendor-kind-guard');
        await expect(guard).toBeVisible(SLOW);
        await expect(guard).toContainText('Your account is set up for products');
        await expect(guard).toContainText('You can ask to add services from Business details.');
        await expect(guard.getByRole('link', { name: 'Go to Business details' })).toHaveAttribute('href', /\/vendors\/business#offering$/);
        await expect(page).toHaveURL(/\/vendors\/services$/); // no redirect
        // The add form is guarded too.
        await page.goto('/en/vendors/services/add');
        await expect(page.getByTestId('vendor-kind-guard')).toBeVisible(SLOW);
        await page.context().close();
    });

    test('SERVICES vendor: no Products tab, products pages show the panel, empty states offer Add service', async () => {
        const { page } = await openVendor(browser, '/vendors', workspace('SERVICES'));
        await expect(nav(page).getByRole('link', { name: 'Services' })).toBeVisible(SLOW);
        await expect(nav(page).getByRole('link', { name: 'Products' })).toHaveCount(0);
        await expect(page.getByTestId('vendor-frame').getByRole('link', { name: 'Add product' })).toHaveCount(0);
        await expect(page.getByTestId('vendor-frame').getByRole('link', { name: 'Add service' }).first()).toBeVisible();
        for (const path of ['/en/vendors/products', '/en/vendors/products/add-product', '/en/vendors/orders']) {
            await page.goto(path);
            if (path.endsWith('/orders')) {
                // The empty orders state links to the kind the vendor offers, never to add-product.
                await expect(page.getByRole('link', { name: 'Add service' }).first()).toBeVisible(SLOW);
                await expect(page.locator('a[href$="/vendors/products/add-product"]')).toHaveCount(0);
            } else {
                await expect(page.getByTestId('vendor-kind-guard')).toContainText('Your account is set up for services', SLOW);
            }
        }
        await page.context().close();
    });

    test('BOTH vendor sees both tabs; nothing kind-specific shows while the offering is still loading', async () => {
        const { page } = await openVendor(browser, '/vendors', workspace('BOTH'));
        await expect(nav(page).getByRole('link', { name: 'Products' })).toBeVisible(SLOW);
        // Hold the offering read (registered after the fake, so it runs first), then reload.
        let release!: () => void;
        const gate = new Promise<void>((r) => { release = r; });
        await page.context().route('**/graphql', async (route) => {
            if ((route.request().postData() ?? '').includes('GetMyVendorBusiness')) await gate;
            await route.fallback();
        });
        await page.reload();
        // Early on: only the neutral tabs.
        await expect(nav(page).getByRole('link', { name: 'Orders', exact: true })).toBeVisible(SLOW);
        expect(await nav(page).getByRole('link', { name: 'Products' }).count()).toBe(0);
        expect(await nav(page).getByRole('link', { name: 'Services' }).count()).toBe(0);
        release();
        await expect(nav(page).getByRole('link', { name: 'Products' })).toBeVisible({ timeout: 15_000 });
        await expect(nav(page).getByRole('link', { name: 'Services' })).toBeVisible();
        await page.context().close();
    });

    test('a gateway without the new fields behaves as before (both kinds, no error toast)', async () => {
        const { page } = await openVendor(browser, '/vendors', {
            GetMyVendor: { getMyVendor: myVendor() },
            GetMyVendorBusiness: { __errors: [{ message: 'Cannot query field "offering" on type "Vendor".', code: 'GRAPHQL_VALIDATION_FAILED' }] },
        });
        await expect(nav(page).getByRole('link', { name: 'Services' })).toBeVisible(SLOW);
        await expect(nav(page).getByRole('link', { name: 'Products' })).toBeVisible();
        await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
        await page.context().close();
    });
});

// ---------------------------------------------------------------- verification page

const docs = (over: Record<string, Record<string, unknown>> = {}) => DOC_TYPES.map((t) => doc(t, 'NOT_SUBMITTED', over[t] ?? {}));

test.describe('verification page', () => {
    test('NOT_STARTED: plain-words banner, four rows, required label, Upload on each', async () => {
        const { page } = await openVendor(browser, '/vendors/verification', workspace('BOTH', { MyVendorVerification: verification('NOT_STARTED', docs()) }));
        const banner = page.getByTestId('verification-banner');
        await expect(banner).toContainText('Not started', SLOW);
        await expect(page.getByRole('heading', { level: 1, name: 'Verification' })).toBeVisible();
        for (const t of DOC_TYPES) await expect(page.getByTestId(`doc-${t}`)).toBeVisible();
        await expect(page.getByTestId('doc-GOVERNMENT_ID')).toContainText('Required');
        await expect(page.getByTestId('doc-GOVERNMENT_ID')).toContainText('Not submitted');
        await expect(page.getByRole('button', { name: /^Upload / })).toHaveCount(4);
        await expect(nav(page).getByRole('link', { name: 'Verification' })).toHaveAttribute('aria-current', 'page');
        expect(await page.locator('body').innerText()).not.toMatch(UUID);
        await page.context().close();
    });

    test('ACTION_NEEDED: the rejection reason is shown and only that row offers Replace; file and date shown when submitted', async () => {
        const rows = docs({
            GOVERNMENT_ID: { status: 'REJECTED', fileName: 'passport.pdf', uploadedAt: '2026-12-01T10:00:00.000Z', reviewedAt: '2026-12-02T10:00:00.000Z', rejectionReason: 'The photo is blurry. Upload a sharper scan.', attempt: 1 },
            PROOF_OF_ADDRESS: { status: 'IN_REVIEW', fileName: 'bill.png', uploadedAt: '2026-12-01T10:05:00.000Z', attempt: 1 },
            TAX_ID: { status: 'APPROVED', fileName: 'tax.pdf', uploadedAt: '2026-12-01T10:06:00.000Z', reviewedAt: '2026-12-02T09:00:00.000Z', attempt: 1 },
        });
        const { page } = await openVendor(browser, '/vendors/verification', workspace('BOTH', { MyVendorVerification: verification('ACTION_NEEDED', rows) }));
        await expect(page.getByTestId('verification-banner')).toContainText('Action needed', SLOW);
        const rejected = page.getByTestId('doc-GOVERNMENT_ID');
        await expect(rejected).toContainText('Not accepted');
        await expect(rejected).toContainText('The photo is blurry. Upload a sharper scan.');
        await expect(rejected).toContainText('passport.pdf');
        await expect(rejected).toContainText('Dec');
        await expect(rejected.getByRole('button', { name: 'Replace Government ID' })).toBeVisible();
        await expect(page.getByTestId('doc-PROOF_OF_ADDRESS')).toContainText('In review');
        await expect(page.getByTestId('doc-PROOF_OF_ADDRESS').getByRole('button')).toHaveCount(0);
        await expect(page.getByTestId('doc-TAX_ID')).toContainText('Approved');
        await expect(page.getByTestId('doc-TAX_ID').getByRole('button')).toHaveCount(0);
        // Only never-submitted or refused documents can be sent.
        await expect(page.getByRole('button', { name: /^(Upload|Replace) / })).toHaveCount(2);
        // Not by colour alone: every status carries text.
        await page.screenshot({ path: `${SHOTS}/verification-action-needed-desktop.png`, fullPage: true });
        await page.context().close();
    });

    test('VERIFIED: no upload buttons at all', async () => {
        const rows = DOC_TYPES.map((t) => doc(t, 'APPROVED', { fileName: `${t}.pdf`, uploadedAt: '2026-12-01T10:00:00.000Z', attempt: 1 }));
        const { page } = await openVendor(browser, '/vendors/verification', workspace('BOTH', { MyVendorVerification: verification('VERIFIED', rows) }));
        await expect(page.getByTestId('verification-banner')).toContainText('Verified', SLOW);
        await expect(page.getByTestId('verification-banner')).toContainText('Your business is verified');
        await expect(page.getByRole('button', { name: /^(Upload|Replace) / })).toHaveCount(0);
        await expect(page.locator('input[type="file"]')).toHaveCount(0);
        await page.context().close();
    });

    test('a failed read shows a retry panel, not a blank page or a toast', async () => {
        const { page } = await openVendor(browser, '/vendors/verification', {
            ...workspace('BOTH'),
            MyVendorVerification: { __errors: [{ message: 'Cannot query field "myVendorVerification"', code: 'GRAPHQL_VALIDATION_FAILED' }] },
        });
        await expect(page.getByText('We could not load your verification')).toBeVisible(SLOW);
        await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
        await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
        await page.context().close();
    });

    test('upload: checks the file first, then sends EXACTLY the ticket headers, submits the token and refreshes', async () => {
        let submitted = false;
        const ticket = {
            __typename: 'VendorDocumentUploadTicket',
            uploadUrl: 'http://localhost:3000/__e2e-upload/object-1',
            uploadToken: 'token-e2e-1',
            expiresAt: '2030-01-01T00:00:00.000Z',
            headers: [
                { __typename: 'UploadHeader', name: 'Content-Type', value: 'application/pdf' },
                { __typename: 'UploadHeader', name: 'x-goog-content-length-range', value: '1,10485760' },
            ],
        };
        const { page, graphql } = await openVendor(browser, '/vendors/verification', {
            ...workspace('BOTH'),
            MyVendorVerification: () =>
                verification(
                    submitted ? 'IN_PROGRESS' : 'NOT_STARTED',
                    docs(submitted ? { GOVERNMENT_ID: { status: 'IN_REVIEW', fileName: 'id.pdf', uploadedAt: '2026-12-08T10:00:00.000Z', attempt: 1 } } : {}),
                ),
            RequestVendorDocumentUpload: { requestVendorDocumentUpload: ticket },
            SubmitVendorDocument: () => {
                submitted = true;
                return { submitVendorDocument: doc('GOVERNMENT_ID', 'IN_REVIEW', { fileName: 'id.pdf', uploadedAt: '2026-12-08T10:00:00.000Z', attempt: 1 }) };
            },
        });
        const put: Array<{ method: string; headers: Record<string, string>; size: number }> = [];
        await page.route('**/__e2e-upload/**', async (route) => {
            const r = route.request();
            put.push({ method: r.method(), headers: r.headers(), size: r.postDataBuffer()?.length ?? 0 });
            await route.fulfill({ status: 200, body: '' });
        });
        const row = page.getByTestId('doc-GOVERNMENT_ID');
        await expect(row).toBeVisible(SLOW);
        const input = page.getByTestId('file-GOVERNMENT_ID');

        // A wrong type is refused in the browser: nothing is requested.
        await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
        await expect(row.getByRole('alert')).toHaveText('Upload a PDF, JPG or PNG up to 10 MB.');
        expect(graphql.calls.filter((c) => c.name === 'RequestVendorDocumentUpload')).toHaveLength(0);
        // So is a file over 10 MB.
        await input.setInputFiles({ name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
        await expect(row.getByRole('alert')).toHaveText('Upload a PDF, JPG or PNG up to 10 MB.');
        expect(graphql.calls.filter((c) => c.name === 'RequestVendorDocumentUpload')).toHaveLength(0);

        await input.setInputFiles({ name: 'id.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 e2e') });
        await expect.poll(() => put.length, { timeout: 30_000 }).toBe(1);
        expect(graphql.calls.find((c) => c.name === 'RequestVendorDocumentUpload')!.variables).toEqual({
            input: { type: 'GOVERNMENT_ID', fileName: 'id.pdf', contentType: 'application/pdf', sizeBytes: 12 },
        });
        expect(put[0].method).toBe('PUT');
        expect(put[0].headers['content-type']).toBe('application/pdf');
        expect(put[0].headers['x-goog-content-length-range']).toBe('1,10485760');
        // No bearer token or app header goes to the signed URL.
        expect(put[0].headers['authorization']).toBeUndefined();
        expect(put[0].size).toBe(12);
        await expect.poll(() => graphql.calls.filter((c) => c.name === 'SubmitVendorDocument').length, { timeout: 30_000 }).toBe(1);
        expect(graphql.calls.find((c) => c.name === 'SubmitVendorDocument')!.variables).toEqual({ type: 'GOVERNMENT_ID', uploadToken: 'token-e2e-1' });
        // Refreshed: the row now shows the file in review and no button.
        await expect(row).toContainText('In review', { timeout: 30_000 });
        await expect(row).toContainText('id.pdf');
        await expect(row.getByRole('button')).toHaveCount(0);
        await page.context().close();
    });

    test('a refused submit shows the server message in the row', async () => {
        const { page } = await openVendor(browser, '/vendors/verification', {
            ...workspace('BOTH', { MyVendorVerification: verification('NOT_STARTED', docs()) }),
            RequestVendorDocumentUpload: { __errors: [{ message: 'Upload a PDF, JPG or PNG up to 10 MB.', code: 'BAD_USER_INPUT' }] },
        });
        const row = page.getByTestId('doc-TAX_ID');
        await expect(row).toBeVisible(SLOW);
        await page.getByTestId('file-TAX_ID').setInputFiles({ name: 'tax.png', mimeType: 'image/png', buffer: Buffer.from('png') });
        await expect(row.getByRole('alert')).toHaveText('Upload a PDF, JPG or PNG up to 10 MB.');
        await page.context().close();
    });

    test('works at 360px: no sideways scroll, long file names wrap, screenshot', async () => {
        const rows = docs({
            GOVERNMENT_ID: { status: 'REJECTED', fileName: 'a-very-long-file-name-for-my-passport-scan-final-version-2026.pdf', uploadedAt: '2026-12-01T10:00:00.000Z', rejectionReason: 'The photo is blurry. Upload a sharper scan of the whole page.', attempt: 1 },
        });
        const { page } = await openVendor(browser, '/vendors/verification', workspace('BOTH', { MyVendorVerification: verification('ACTION_NEEDED', rows) }), { width: 360, height: 740 });
        await expect(page.getByTestId('verification-banner')).toBeVisible(SLOW);
        expect(await overflow(page)).toBe(false);
        await page.screenshot({ path: `${SHOTS}/verification-action-needed-360.png`, fullPage: true });
        await page.context().close();
    });
});

// ---------------------------------------------------------------- business details + offering change

test.describe('business details', () => {
    test('says it is all public; client validation mirrors the contract and blocks the request', async () => {
        const { page, graphql } = await openVendor(browser, '/vendors/business', workspace('BOTH'));
        await expect(page.getByTestId('public-notice')).toContainText('Everything on this page is shown on your public vendor page.', SLOW);
        await page.getByLabel('Business name').fill('A');
        await page.getByLabel(/Business email/).fill('not-an-email');
        await page.getByLabel(/Business phone/).fill('0241234567');
        await page.getByLabel(/Website/).fill('javascript:alert(1)');
        await page.getByRole('button', { name: 'Save business details' }).click();
        await expect(page.getByText('Use at least 2 characters.')).toBeVisible();
        await expect(page.getByText('Enter a valid email address.')).toBeVisible();
        await expect(page.getByText(/Enter the number with its country code/).first()).toBeVisible();
        await expect(page.getByText('Enter a web address that starts with http:// or https://.')).toBeVisible();
        expect(graphql.calls.filter((c) => c.name === 'UpdateMyVendorProfile')).toHaveLength(0);
        // The first invalid field takes focus.
        await expect(page.getByLabel('Business name')).toBeFocused();
        await page.context().close();
    });

    test('a valid form sends every field (phone normalised, empty fields as null, country as ISO code)', async () => {
        const { page, graphql } = await openVendor(browser, '/vendors/business', {
            ...workspace('BOTH'),
            UpdateMyVendorProfile: (v: Record<string, unknown>) => ({ updateMyVendorProfile: business({ displayName: (v.input as { displayName: string }).displayName }) }),
        });
        await expect(page.getByTestId('public-notice')).toBeVisible(SLOW);
        await page.getByLabel('Business name').fill('Ama Crafts Ltd');
        await page.getByLabel(/About your business/).fill('Handmade baskets from Bolgatanga.');
        await page.getByLabel(/Business email/).fill('hello@amacrafts.example');
        await page.getByLabel(/Business phone/).fill('+233 24 123-4567');
        await page.getByLabel(/Website/).fill('https://amacrafts.example');
        await page.getByLabel(/Address line 1/).fill('12 Market Road');
        await page.getByLabel(/^City/).fill('Accra');
        await page.getByLabel(/Country/).selectOption('GH');
        await page.getByRole('button', { name: 'Save business details' }).click();
        await expect.poll(() => graphql.calls.filter((c) => c.name === 'UpdateMyVendorProfile').length, { timeout: 30_000 }).toBe(1);
        expect(graphql.calls.find((c) => c.name === 'UpdateMyVendorProfile')!.variables).toEqual({
            input: {
                displayName: 'Ama Crafts Ltd',
                description: 'Handmade baskets from Bolgatanga.',
                logoUrl: null,
                businessEmail: 'hello@amacrafts.example',
                businessPhone: '+233241234567',
                website: 'https://amacrafts.example',
                address: { line1: '12 Market Road', line2: null, city: 'Accra', region: null, postalCode: null, country: 'GH' },
            },
        });
        await expect(page.getByText('Business details saved.')).toBeVisible();
        await page.context().close();
    });

    test('a refused save shows the server message inline', async () => {
        const { page } = await openVendor(browser, '/vendors/business', {
            ...workspace('BOTH'),
            UpdateMyVendorProfile: { __errors: [{ message: 'That website address is not allowed.', code: 'BAD_USER_INPUT' }] },
        });
        await expect(page.getByTestId('public-notice')).toBeVisible(SLOW);
        await page.getByRole('button', { name: 'Save business details' }).click();
        await expect(page.getByRole('alert').filter({ hasText: 'That website address is not allowed.' })).toBeVisible();
        await page.context().close();
    });

    test('logo goes through the existing signed-upload path and its read URL is saved', async () => {
        const { page, graphql } = await openVendor(browser, '/vendors/business', {
            ...workspace('BOTH'),
            RequestVendorUploadUrl: { requestVendorUploadUrl: { __typename: 'UploadUrlDTO', uploadUrl: 'http://localhost:3000/__e2e-logo/1', readUrl: 'https://storage.example/logo-1.png', objectKey: 'k' } },
            UpdateMyVendorProfile: { updateMyVendorProfile: business() },
        });
        await page.route('**/__e2e-logo/**', (route) => route.fulfill({ status: 200, body: '' }));
        await expect(page.getByTestId('public-notice')).toBeVisible(SLOW);
        await page.getByTestId('logo-file').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from('png') });
        await expect.poll(() => graphql.calls.filter((c) => c.name === 'RequestVendorUploadUrl').length, { timeout: 30_000 }).toBe(1);
        expect(graphql.calls.find((c) => c.name === 'RequestVendorUploadUrl')!.variables).toMatchObject({ fileType: 'logo', contentType: 'image/png' });
        await expect(page.getByRole('button', { name: 'Change logo' })).toBeVisible();
        await page.getByRole('button', { name: 'Save business details' }).click();
        await expect.poll(() => graphql.calls.filter((c) => c.name === 'UpdateMyVendorProfile').length).toBe(1);
        expect((graphql.calls.find((c) => c.name === 'UpdateMyVendorProfile')!.variables.input as { logoUrl: string }).logoUrl).toBe('https://storage.example/logo-1.png');
        await page.context().close();
    });

    test('offering: request a change with a reason, see it pending, cancel it', async () => {
        let pending: Record<string, unknown> | null = null;
        const request = (offering: string, reason: string | null) => ({
            __typename: 'VendorOfferingChangeRequest',
            id: 'req-e2e-1',
            status: 'PENDING',
            fromOffering: 'SERVICES',
            toOffering: offering,
            reason,
            decisionNote: null,
            requestedAt: '2026-12-08T10:00:00.000Z',
            decidedAt: null,
        });
        const { page, graphql } = await openVendor(browser, '/vendors/business#offering', {
            ...workspace('SERVICES'),
            GetMyVendorBusiness: () => ({ getMyVendor: business({ offering: 'SERVICES', pendingOfferingChange: pending }) }),
            RequestVendorOfferingChange: (v: Record<string, unknown>) => {
                pending = request(v.offering as string, (v.reason as string | null) ?? null);
                return { requestVendorOfferingChange: pending };
            },
            CancelVendorOfferingChange: () => {
                pending = null;
                return { cancelVendorOfferingChange: true };
            },
        });
        await expect(page.getByTestId('current-offering')).toContainText('Services', SLOW);
        // The current offering is not offered as a choice.
        await expect(page.getByRole('radio')).toHaveCount(2);
        await page.getByRole('button', { name: 'Request change' }).click();
        await expect(page.getByText('Choose what you want to offer.')).toBeVisible();
        await page.getByRole('radio', { name: 'Products and services' }).check({ force: true });
        await page.getByLabel(/Reason/).fill('I now sell crafts too.');
        await page.getByRole('button', { name: 'Request change' }).click();
        await expect.poll(() => graphql.calls.filter((c) => c.name === 'RequestVendorOfferingChange').length, { timeout: 30_000 }).toBe(1);
        expect(graphql.calls.find((c) => c.name === 'RequestVendorOfferingChange')!.variables).toEqual({ offering: 'BOTH', reason: 'I now sell crafts too.' });
        const box = page.getByTestId('pending-offering');
        await expect(box).toContainText('Waiting for review: change to Products and services', { timeout: 30_000 });
        await expect(box).toContainText('I now sell crafts too.');
        await expect(page.getByRole('button', { name: 'Request change' })).toHaveCount(0);
        await page.screenshot({ path: `${SHOTS}/business-offering-pending-desktop.png`, fullPage: true });
        await box.getByRole('button', { name: 'Cancel request' }).click();
        await expect.poll(() => graphql.calls.filter((c) => c.name === 'CancelVendorOfferingChange').length, { timeout: 30_000 }).toBe(1);
        await expect(page.getByTestId('pending-offering')).toHaveCount(0, { timeout: 30_000 });
        await expect(page.getByRole('button', { name: 'Request change' })).toBeVisible();
        await page.context().close();
    });

    test('a refused request (second pending change) shows the server message', async () => {
        const { page } = await openVendor(browser, '/vendors/business', {
            ...workspace('PRODUCTS'),
            RequestVendorOfferingChange: { __errors: [{ message: 'You already have a change waiting for review.', code: 'BAD_USER_INPUT' }] },
        });
        await expect(page.getByTestId('current-offering')).toBeVisible(SLOW);
        await page.getByRole('radio', { name: 'Services', exact: true }).check({ force: true });
        await page.getByRole('button', { name: 'Request change' }).click();
        await expect(page.getByRole('alert').filter({ hasText: 'You already have a change waiting for review.' })).toBeVisible();
        await page.context().close();
    });

    test('360px: no sideways scroll on the form and the offering section; screenshots', async () => {
        const { page } = await openVendor(
            browser,
            '/vendors/business',
            workspace('BOTH', { GetMyVendorBusiness: { getMyVendor: business({ businessEmail: 'hello@amacrafts.example', businessPhone: '+233241234567', website: 'https://amacrafts.example', address: { __typename: 'VendorAddress', line1: '12 Market Road', line2: null, city: 'Accra', region: null, postalCode: null, country: 'GH' } }) } }),
            { width: 360, height: 740 },
        );
        await expect(page.getByTestId('public-notice')).toBeVisible(SLOW);
        expect(await overflow(page)).toBe(false);
        await page.screenshot({ path: `${SHOTS}/business-360.png`, fullPage: true });
        await page.context().close();
        const desk = await openVendor(browser, '/vendors/business', workspace('BOTH'));
        await expect(desk.page.getByTestId('public-notice')).toBeVisible(SLOW);
        await desk.page.screenshot({ path: `${SHOTS}/business-desktop.png`, fullPage: true });
        await desk.page.context().close();
    });
});

// ---------------------------------------------------------------- address reminder + transparency

const ADDRESS = { __typename: 'VendorAddress', line1: '12 Market Road', line2: null, city: 'Accra', region: null, postalCode: null, country: 'GH' };

test.describe('address reminder and owner transparency', () => {
    test('overview and business page nudge until street + city + country exist; dismiss is per visit', async () => {
        const { page } = await openVendor(browser, '/vendors', workspace('BOTH', { GetMyVendorBusiness: { getMyVendor: business({ address: { ...ADDRESS, city: null } }) } }));
        const reminder = page.getByTestId('address-reminder');
        await expect(reminder).toBeVisible(SLOW);
        await expect(reminder).toContainText('buyers trust vendors with an address');
        await expect(reminder.getByRole('link', { name: 'Add address' })).toHaveAttribute('href', /\/vendors\/business$/);
        await reminder.getByRole('button', { name: 'Hide this reminder for now' }).click();
        await expect(page.getByTestId('address-reminder')).toHaveCount(0);
        // Back on the business page it shows again (dismissal only lasts for the screen it was on).
        await page.goto('/en/vendors/business');
        await expect(page.getByTestId('address-reminder')).toBeVisible(SLOW);
        await expect(page.getByTestId('address-recommended')).toContainText('Recommended: buyers trust vendors with an address.');
        await page.context().close();
    });

    test('no reminder once line1, city and country are filled', async () => {
        const { page } = await openVendor(browser, '/vendors', workspace('BOTH', { GetMyVendorBusiness: { getMyVendor: business({ address: ADDRESS }) } }));
        await expect(nav(page).getByRole('link', { name: 'Orders', exact: true })).toBeVisible(SLOW);
        await expect(page.getByTestId('address-reminder')).toHaveCount(0);
        await page.goto('/en/vendors/business');
        await expect(page.getByTestId('public-notice')).toBeVisible(SLOW);
        await expect(page.getByTestId('address-reminder')).toHaveCount(0);
        await page.context().close();
    });

    test('the business notice and the sign-up step say buyers see the owner name', async () => {
        const { page } = await openVendor(browser, '/vendors/business', workspace('BOTH'));
        await expect(page.getByTestId('public-notice')).toContainText('Buyers see your name as the person running this vendor.', SLOW);
        await page.context().close();
        const reg = await openVendor(browser, '/becomeavendor');
        await expect(reg.page.getByRole('heading', { level: 1 })).toBeVisible(SLOW);
        await pastIntro(reg.page);
        await reg.page.getByRole('radio', { name: /^Both/ }).check({ force: true });
        await reg.page.getByRole('radio', { name: /No, I sell as an individual/ }).check({ force: true });
        await reg.page.getByRole('button', { name: 'Continue' }).click();
        await expect(reg.page.getByText('Buyers see your name as the person running this vendor.')).toBeVisible();
        await reg.page.context().close();
    });
});
