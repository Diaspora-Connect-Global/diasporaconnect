/**
 * Shared class strings for the vendor workspace, so every vendor screen uses
 * the same pieces as the rest of the redesigned app (wallet, circles, Discover).
 * Brand colour only through the tokens; never a hex or a `*-blue-*` utility.
 */

/** A white panel: lists, tables, forms, stat tiles. */
export const VENDOR_CARD = 'rounded-2xl border border-border-subtle bg-surface-default';

/** Padding inside a panel that holds a form or text. */
export const VENDOR_CARD_PAD = 'p-4 sm:p-6';

/** Heading of a block inside a screen (the screen's own title is the h1 in VendorScreenHeading). */
export const VENDOR_SECTION_TITLE = 'text-lg font-semibold text-text-primary sm:text-xl';

const BTN_BASE =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand disabled:cursor-not-allowed disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0';

/** The screen's one main action. */
export const VENDOR_BTN_PRIMARY = `${BTN_BASE} bg-surface-brand text-white hover:bg-surface-brand/90`;

/** Secondary actions (cancel, filters, "see all" as a button). */
export const VENDOR_BTN_SECONDARY = `${BTN_BASE} border border-border-subtle bg-surface-default text-text-primary hover:bg-surface-subtle`;

/** Destructive actions (delete). */
export const VENDOR_BTN_DANGER = `${BTN_BASE} border border-border-subtle bg-surface-default text-text-danger hover:bg-surface-danger`;

/** A text link inside a row or a heading ("See all", "View order"). */
export const VENDOR_LINK =
  'inline-flex items-center gap-1 rounded text-sm font-semibold text-text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand';

/** Form controls: 16 px on phones so iOS does not zoom on focus. */
export const VENDOR_INPUT =
  'w-full min-h-11 rounded-xl border border-border-subtle bg-surface-default px-3 py-2 text-base text-text-primary placeholder:text-text-secondary focus:border-border-brand focus:outline-none focus:ring-2 focus:ring-text-brand/30 sm:text-sm';

export const VENDOR_LABEL = 'mb-1.5 block text-sm font-medium text-text-primary';

/** Table pieces (wide screens); on phones render rows as stacked cards instead. */
export const VENDOR_TH = 'px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-text-secondary';
export const VENDOR_TD = 'px-4 py-3 text-sm text-text-primary';
