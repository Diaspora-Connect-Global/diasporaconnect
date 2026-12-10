import type { ProductPreorder, UpsertProductPreorderInput } from '@/services/gql/types/commerceVendor';

import { isoToLocalInput, localInputToIso, minorToInput, parseMajorToMinor } from './money';

/** Sale type shown on the product form. LAUNCHED is read-only and never chosen here. */
export type SaleType = 'NOW' | 'COMING_SOON' | 'PRE_ORDER';

export interface PreorderFormState {
  saleType: SaleType;
  expectedDate: string; // yyyy-mm-dd
  eaEnabled: boolean;
  eaPrice: string; // major units, as typed
  eaStarts: string; // datetime-local
  eaEnds: string;
  eaLimit: string;
  eaWaitlistOnly: boolean;
  depEnabled: boolean;
  depPrice: string;
  depMode: 'FIXED' | 'PERCENT';
  depFixed: string;
  depPercent: string;
  depStarts: string;
  depEnds: string;
  depLimit: string;
  balanceMode: 'FIXED_DATE' | 'DAYS_AFTER_LAUNCH';
  balanceDate: string; // yyyy-mm-dd
  balanceDays: string;
  refundable: boolean;
  terms: string;
  notify: boolean;
}

export const TERMS_MAX = 2000;

export const EMPTY_PREORDER_FORM: PreorderFormState = {
  saleType: 'NOW',
  expectedDate: '',
  eaEnabled: true,
  eaPrice: '',
  eaStarts: '',
  eaEnds: '',
  eaLimit: '',
  eaWaitlistOnly: true,
  depEnabled: false,
  depPrice: '',
  depMode: 'FIXED',
  depFixed: '',
  depPercent: '',
  depStarts: '',
  depEnds: '',
  depLimit: '',
  balanceMode: 'DAYS_AFTER_LAUNCH',
  balanceDate: '',
  balanceDays: '7',
  refundable: true,
  terms: '',
  notify: false,
};

/** A date-only value is stored at noon UTC so no timezone shifts it to the neighbouring day. */
export const dateToIso = (v: string): string | null => (v ? `${v}T12:00:00.000Z` : null);
export const isoToDate = (iso: string | null | undefined): string => (iso ? iso.slice(0, 10) : '');

/** The saved pre-order setup -> form state (minor units -> input text, display boundary). */
export function formFromPreorder(p: ProductPreorder): PreorderFormState {
  const base = EMPTY_PREORDER_FORM;
  const ea = p.early_access;
  const dep = p.deposit;
  return {
    ...base,
    saleType: p.stage === 'PRE_ORDER' ? 'PRE_ORDER' : p.stage === 'ANNOUNCED' ? 'COMING_SOON' : 'NOW',
    expectedDate: isoToDate(p.expected_release_at),
    eaEnabled: ea.enabled,
    eaPrice: ea.price_minor ? minorToInput(ea.price_minor) : '',
    eaStarts: isoToLocalInput(ea.starts_at),
    eaEnds: isoToLocalInput(ea.ends_at),
    eaLimit: ea.quantity_limit != null ? String(ea.quantity_limit) : '',
    eaWaitlistOnly: p.early_access_waitlist_only,
    depEnabled: dep.enabled,
    depPrice: dep.price_minor ? minorToInput(dep.price_minor) : '',
    depMode: p.deposit_mode === 'PERCENT' ? 'PERCENT' : 'FIXED',
    depFixed: p.deposit_fixed_minor ? minorToInput(p.deposit_fixed_minor) : '',
    depPercent: p.deposit_percent != null ? String(p.deposit_percent) : '',
    depStarts: isoToLocalInput(dep.starts_at),
    depEnds: isoToLocalInput(dep.ends_at),
    depLimit: dep.quantity_limit != null ? String(dep.quantity_limit) : '',
    balanceMode: p.balance_due_mode === 'FIXED_DATE' ? 'FIXED_DATE' : 'DAYS_AFTER_LAUNCH',
    balanceDate: isoToDate(p.balance_due_at),
    balanceDays: p.balance_due_days != null ? String(p.balance_due_days) : '7',
    refundable: p.deposit_refundable,
    terms: p.cancellation_terms ?? '',
    notify: false,
  };
}

export type PreorderErrors = Partial<
  Record<
    | 'expectedDate'
    | 'tiers'
    | 'eaPrice'
    | 'eaWindow'
    | 'eaLimit'
    | 'depPrice'
    | 'depFixed'
    | 'depPercent'
    | 'depWindow'
    | 'depLimit'
    | 'balanceDate'
    | 'balanceDays'
    | 'terms',
    string
  >
>;

type Translate = (key: string, values?: Record<string, string | number>) => string;

const positiveInt = (s: string): number | null => {
  if (!/^\d+$/.test(s.trim())) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
};

/** What the customer pays now and later, per unit, for the live preview (null = not computable yet). */
export function depositSplit(s: PreorderFormState): { deposit: number; balance: number } | null {
  const total = parseMajorToMinor(s.depPrice);
  if (!total) return null;
  let deposit: number | null = null;
  if (s.depMode === 'FIXED') deposit = parseMajorToMinor(s.depFixed);
  else {
    const pct = positiveInt(s.depPercent);
    if (pct != null && pct >= 1 && pct <= 99) deposit = Math.round((total * pct) / 100);
  }
  if (!deposit || deposit >= total) return null;
  return { deposit, balance: total - deposit };
}

/** Mirrors spec 5.2. `retailMinor` is the product's normal price when known (0/null = unknown). */
export function validatePreorder(s: PreorderFormState, retailMinor: number | null, t: Translate): PreorderErrors {
  const e: PreorderErrors = {};
  if (s.saleType === 'NOW') return e;

  if (s.saleType === 'PRE_ORDER' && !s.eaEnabled && !s.depEnabled) e.tiers = t('errors.noTier');

  const windowError = (start: string, end: string) => {
    const a = localInputToIso(start);
    const b = localInputToIso(end);
    return a && b && new Date(b).getTime() <= new Date(a).getTime() ? t('errors.windowOrder') : undefined;
  };
  const limitError = (v: string) => (v.trim() && (positiveInt(v) == null || Number(v) < 1) ? t('errors.limit') : undefined);

  if (s.eaEnabled) {
    const price = parseMajorToMinor(s.eaPrice);
    if (!price || price <= 0) e.eaPrice = t('errors.price');
    else if (retailMinor && price > retailMinor) e.eaPrice = t('errors.aboveRetail');
    e.eaWindow = windowError(s.eaStarts, s.eaEnds);
    e.eaLimit = limitError(s.eaLimit);
  }

  if (s.depEnabled) {
    const price = parseMajorToMinor(s.depPrice);
    if (!price || price <= 0) e.depPrice = t('errors.price');
    else if (retailMinor && price > retailMinor) e.depPrice = t('errors.aboveRetail');
    if (s.depMode === 'FIXED') {
      const fixed = parseMajorToMinor(s.depFixed);
      if (!fixed || fixed <= 0) e.depFixed = t('errors.price');
      else if (price && fixed >= price) e.depFixed = t('errors.depositBelowPrice');
    } else {
      const pct = positiveInt(s.depPercent);
      if (pct == null || pct < 1 || pct > 99) e.depPercent = t('errors.percent');
    }
    e.depWindow = windowError(s.depStarts, s.depEnds);
    e.depLimit = limitError(s.depLimit);
  }

  if (s.balanceMode === 'FIXED_DATE') {
    if (!s.balanceDate) e.balanceDate = t('errors.balanceDate');
    else if (s.expectedDate && s.balanceDate < s.expectedDate) e.balanceDate = t('errors.balanceBeforeRelease');
  } else {
    const d = positiveInt(s.balanceDays);
    if (d == null || d > 365) e.balanceDays = t('errors.balanceDays');
  }

  if (s.terms.length > TERMS_MAX) e.terms = t('errors.terms', { max: TERMS_MAX });

  // Drop undefined entries so `Object.keys(e).length` means "has errors".
  (Object.keys(e) as (keyof PreorderErrors)[]).forEach((k) => e[k] === undefined && delete e[k]);
  return e;
}

/** Form state -> the upsert input. Call only after validatePreorder returned no errors. */
export function toUpsertInput(productId: string, s: PreorderFormState, isEdit: boolean): UpsertProductPreorderInput {
  const tier = (enabled: boolean, price: string, starts: string, ends: string, limit: string) => ({
    enabled,
    price_minor: enabled ? parseMajorToMinor(price) : null,
    starts_at: enabled ? localInputToIso(starts) : null,
    ends_at: enabled ? localInputToIso(ends) : null,
    quantity_limit: enabled && limit.trim() ? Number(limit) : null,
  });
  return {
    product_id: productId,
    stage: s.saleType === 'PRE_ORDER' ? 'PRE_ORDER' : 'ANNOUNCED',
    expected_release_at: dateToIso(s.expectedDate),
    early_access: tier(s.eaEnabled, s.eaPrice, s.eaStarts, s.eaEnds, s.eaLimit),
    early_access_waitlist_only: s.eaWaitlistOnly,
    deposit: tier(s.depEnabled, s.depPrice, s.depStarts, s.depEnds, s.depLimit),
    deposit_mode: s.depEnabled ? s.depMode : null,
    deposit_fixed_minor: s.depEnabled && s.depMode === 'FIXED' ? parseMajorToMinor(s.depFixed) : null,
    deposit_percent: s.depEnabled && s.depMode === 'PERCENT' ? Number(s.depPercent) : null,
    balance_due_mode: s.balanceMode,
    balance_due_at: s.balanceMode === 'FIXED_DATE' ? dateToIso(s.balanceDate) : null,
    balance_due_days: s.balanceMode === 'DAYS_AFTER_LAUNCH' ? Number(s.balanceDays) : null,
    deposit_refundable: s.refundable,
    cancellation_terms: s.terms.trim() || null,
    notify_customers: isEdit ? s.notify : false,
  };
}
