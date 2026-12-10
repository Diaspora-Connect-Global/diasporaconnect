/**
 * `/events` "Hosting" tab (More page "Events I'm hosting", 2026-12-09): events belong to the
 * organisation, so "mine" means the upcoming events of the communities/associations the viewer
 * administers. Only organisers see the tab; `?tab=hosting` opens it, and falls back to Attending
 * for everyone else.
 */
import { test, expect, type Browser } from '@playwright/test';
import { openBrowser } from '../support/browser';
import { ADMIN_OF_ORGANISER, MEMBER_ONLY, OWNER_ID } from '../support/eventFixtures';
import { UUID, event, FUTURE, PAST, open } from '../redesign/fixtures';

let browser: Browser;
test.beforeAll(async () => {
    browser = await openBrowser();
});
test.afterAll(async () => {
    await browser?.close();
});

const owned = (id: string, title: string, startAt: string) =>
    event(id, title, startAt, {
        description: null,
        registrationCount: 4,
        availableSpots: null,
        ownerType: 'community',
        ownerId: OWNER_ID,
        registrationMode: 'IN_APP',
        registrationLink: null,
        registrationFormFields: [],
    });

const HOSTED = {
    GetEventsByOwner: {
        getEventsByOwner: {
            __typename: 'EventList',
            total: 2,
            events: [owned('evt-host-1', 'Ghana Union Christmas Gala', FUTURE), owned('evt-host-old', 'Last year’s picnic', PAST)],
        },
    },
};

test('an organiser opens ?tab=hosting: the upcoming events of their organisation, past ones left out', async () => {
    const { page } = await open(browser, '/events?tab=hosting', { ...ADMIN_OF_ORGANISER, ...HOSTED } as never);
    const tab = page.getByTestId('your-events-tab-hosting');
    await expect(tab).toBeVisible({ timeout: 90_000 });
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    const mine = page.getByTestId('your-events');
    await expect(mine).toContainText('Ghana Union Christmas Gala');
    await expect(mine).not.toContainText('Last year’s picnic');
    expect(await mine.innerText()).not.toMatch(UUID);
    await page.context().close();
});

test('not an organiser: no Hosting tab, and ?tab=hosting shows Attending', async () => {
    const { page } = await open(browser, '/events?tab=hosting', { ...MEMBER_ONLY, ...HOSTED } as never);
    await expect(page.getByTestId('your-events-tab-events')).toBeVisible({ timeout: 90_000 });
    await expect(page.getByTestId('your-events-tab-events')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('your-events-tab-hosting')).toHaveCount(0);
    await page.context().close();
});
