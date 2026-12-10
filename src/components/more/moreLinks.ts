/**
 * Every destination the More page offers, as data.
 *
 * Only REAL destinations: each `href` is a page that exists today (the spec
 * e2e/more/more-links.spec.ts checks every one against `isKnownAppPath`).
 *
 * The page has three parts (design V4, approved 2026-12-09):
 * - "Explore DiaspoPlug": always shown. The three big sections with their own
 *   pages (photo cards), then the people places (tiles).
 * - "Your stuff": one row per thing the viewer really has going on. Each row is
 *   shown only when its live data says there is something (see useYourStuff).
 * - "Start something": shown until the viewer has done it.
 *
 * Kept free of React/icon imports so the spec can import it under Node; the
 * page maps each `key` to its icon (moreIcons.ts).
 */

export type MoreTone = 'brand' | 'info' | 'success' | 'warning' | 'danger';

export type ExploreFeaturedKey = 'opportunities' | 'events' | 'marketplace';
export type ExplorePlaceKey = 'communities' | 'associations' | 'circles' | 'groups' | 'people';

/** The three sections with their own page, shown as photo cards. */
export const EXPLORE_FEATURED: readonly { key: ExploreFeaturedKey; href: string; photo: 'job' | 'event' | 'product' }[] = [
  { key: 'opportunities', href: '/opportunities', photo: 'job' },
  { key: 'events', href: '/events', photo: 'event' },
  { key: 'marketplace', href: '/marketplace', photo: 'product' },
];

/** The people places, in the order the owner asked for (Associations right after Communities). */
export const EXPLORE_PLACES: readonly { key: ExplorePlaceKey; href: string }[] = [
  { key: 'communities', href: '/community' },
  { key: 'associations', href: '/association' },
  { key: 'circles', href: '/circles' },
  { key: 'groups', href: '/groups' },
  { key: 'people', href: '/people' },
];

export type StuffKey =
  | 'applications'
  | 'posted'
  | 'tickets'
  | 'hosting'
  | 'shop'
  | 'orders'
  | 'requests'
  | 'invitations'
  | 'orgApplication'
  | 'saved'
  | 'wallet';

/** Where each "Your stuff" row goes, in the order the rows are shown. */
export const STUFF_LINKS: Readonly<Record<StuffKey, string>> = {
  applications: '/opportunities',
  posted: '/opportunities/mine',
  tickets: '/events',
  hosting: '/events?tab=hosting',
  shop: '/vendors',
  orders: '/orders',
  requests: '/requests',
  invitations: '/circles/invitations',
  orgApplication: '/apply/status',
  saved: '/saved',
  wallet: '/wallet',
};

export const STUFF_ORDER: readonly StuffKey[] = [
  'applications',
  'posted',
  'tickets',
  'hosting',
  'shop',
  'orders',
  'requests',
  'invitations',
  'orgApplication',
  'saved',
  'wallet',
];

export type StartKey = 'sell' | 'organise';

/** "Start something" tiles; each disappears once the viewer has done it. */
export const START_LINKS: readonly { key: StartKey; href: string }[] = [
  { key: 'sell', href: '/becomeavendor' },
  { key: 'organise', href: '/apply' },
];

/** Plain links in the help card (support and legal). */
export const MORE_RAIL_LINKS: readonly { key: 'contact' | 'privacy' | 'terms' | 'about'; href: string }[] = [
  { key: 'contact', href: '/contact' },
  { key: 'privacy', href: '/privacy' },
  { key: 'terms', href: '/terms' },
  { key: 'about', href: '/about' },
];

/** Account links in the rail's profile card. */
export const MORE_ACCOUNT_LINKS = {
  profile: '/profile',
  network: '/friends',
  verify: '/verifykyc',
  settings: '/settings',
} as const;
