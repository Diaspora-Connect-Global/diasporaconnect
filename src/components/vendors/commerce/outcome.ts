/**
 * Apollo (errorPolicy 'all') RESOLVES a refused mutation with `error` set instead of
 * throwing, so a success toast must be gated on `refusalOf(...)` first. The marketplace
 * gateway refuses with a stable `extensions.code`; `codesOf` finds it wherever Apollo put it.
 */

export interface Refusal {
  codes: string[];
  message?: string;
}

type CodeCarrier = { code?: unknown; extensions?: { code?: unknown } };

function collect(error: unknown, into: Set<string>, depth = 0): void {
  if (!error || typeof error !== 'object' || depth > 4) return;
  const root = error as CodeCarrier & {
    graphQLErrors?: CodeCarrier[];
    errors?: CodeCarrier[];
    cause?: unknown;
  };
  const add = (v: unknown) => {
    if (typeof v === 'string' && v) into.add(v.toUpperCase());
  };
  add(root.code);
  add(root.extensions?.code);
  for (const list of [root.graphQLErrors, root.errors]) {
    if (Array.isArray(list)) for (const item of list) collect(item, into, depth + 1);
  }
  collect(root.cause, into, depth + 1);
}

export function codesOf(error: unknown): string[] {
  const out = new Set<string>();
  collect(error, out);
  return [...out];
}

function messageOf(error: unknown): string | undefined {
  return error instanceof Error ? error.message : typeof error === 'string' ? error : undefined;
}

/**
 * null when the mutation really succeeded. Boolean mutations must return `true`; wrapper
 * mutations (`success`/`message`) must not report `success: false`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function refusalOf(result: any, selector: (data: any) => unknown): Refusal | null {
  if (result?.error) return { codes: codesOf(result.error), message: messageOf(result.error) };
  const value = result?.data ? selector(result.data) : undefined;
  if (value == null || value === false) return { codes: [] };
  if (typeof value === 'object' && (value as { success?: unknown }).success === false) {
    return { codes: [], message: (value as { message?: string | null }).message ?? undefined };
  }
  return null;
}

/** For a thrown error (network failure, or a client that throws). */
export function refusalFromThrown(error: unknown): Refusal {
  return { codes: codesOf(error), message: messageOf(error) };
}

export const COMMERCE_ERROR_CODES = [
  'PAYMENT_METHOD_NOT_ACCEPTED',
  'PREORDER_STAGE_CLOSED',
  'PREORDER_TIER_UNAVAILABLE',
  'PREORDER_SOLD_OUT',
  'PREORDER_WAITLIST_REQUIRED',
  'PREORDER_ALREADY_PLACED',
  'PREORDER_HAS_OPEN_ORDERS',
  'PRODUCT_NOT_ON_SALE_YET',
  'PAYMENT_EXCEEDS_OUTSTANDING',
  'PAYMENT_NOT_ALLOWED_FOR_METHOD',
  'PAYMENT_LINK_INVALID',
  'PAYMENT_LINK_LIMIT',
  'ORDER_TRANSITION_NOT_ALLOWED',
  'NOT_ORDER_VENDOR',
  'NOT_ORDER_BUYER',
  'INVALID_INPUT',
] as const;

/** The first known code in a refusal, or null (the caller then shows its generic text). */
export function knownCode(refusal: Refusal): (typeof COMMERCE_ERROR_CODES)[number] | null {
  return COMMERCE_ERROR_CODES.find((c) => refusal.codes.includes(c)) ?? null;
}
