'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';

/** The stable refusal codes of the flexible-payments / pre-order API (spec section 11). */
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

type Listed = { extensions?: { code?: unknown }; code?: unknown };
type ErrorLike = Listed & { graphQLErrors?: Listed[]; errors?: Listed[]; cause?: unknown };

/** Every `extensions.code` carried by an Apollo error (v3 `graphQLErrors`, v4 `errors`, nested causes). */
export function errorCodes(error: unknown, depth = 0): string[] {
  const root = error as ErrorLike | null | undefined;
  if (!root || typeof root !== 'object' || depth > 3) return [];
  const out: string[] = [];
  const push = (v: unknown) => {
    if (typeof v === 'string' && v) out.push(v.toUpperCase());
  };
  push(root.extensions?.code);
  push(root.code);
  for (const list of [root.graphQLErrors, root.errors]) {
    if (Array.isArray(list)) for (const item of list) push(item?.extensions?.code ?? item?.code);
  }
  if (root.cause) out.push(...errorCodes(root.cause, depth + 1));
  return out;
}

/** The first known commerce code in an error, or null. */
export function commerceErrorCode(error: unknown): (typeof COMMERCE_ERROR_CODES)[number] | null {
  const known = new Set<string>(COMMERCE_ERROR_CODES);
  const hit = errorCodes(error).find((c) => known.has(c));
  return (hit as (typeof COMMERCE_ERROR_CODES)[number] | undefined) ?? null;
}

/**
 * Returns a function that turns a refusal into translated text. Backend messages are English
 * only and are never shown: a known code maps to its translation, anything else to `generic`.
 */
export function useCommerceErrorText() {
  const t = useTranslations('commerceBuyer.errors');
  return useCallback(
    (error: unknown, fallback: 'generic' | 'paymentReport' | 'cancel' | 'order' | 'waitlist' = 'generic'): string => {
      const code = commerceErrorCode(error);
      return code ? t(code) : t(fallback);
    },
    [t],
  );
}
