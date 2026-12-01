import type { DocumentNode } from 'graphql';
import { extractErrorCode, type OrgCallResult } from '@/lib/orgApplication';

/** Result `data` as the screens read it (`d => d.someOperation`); the server contract is documented in orgApplications.ts. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GqlData = Record<string, any>;

/** The two Apollo methods the org screens need (lets tests pass a fake). */
export interface OrgGqlClient {
  query: (o: { query: DocumentNode; variables?: Record<string, unknown>; context?: Record<string, unknown>; errorPolicy?: 'all'; fetchPolicy?: 'no-cache' }) => Promise<unknown>;
  mutate: (o: { mutation: DocumentNode; variables?: Record<string, unknown>; context?: Record<string, unknown>; errorPolicy?: 'all'; fetchPolicy?: 'no-cache' }) => Promise<unknown>;
}

const CTX = { silentErrors: true };

/**
 * The app's Apollo client uses errorPolicy 'all': a refused operation RESOLVES with an `error` (and
 * usually `data: null`). Nothing is written to the Apollo cache ('no-cache'): the app persists that cache to
 * localStorage, and these results hold personal details and the status token (a query argument). Success is only reported when there is no error AND `pick` finds a value.
 */
function read<T>(result: unknown, pick: (d: GqlData) => T | null | undefined): OrgCallResult<T> {
  const r = result as { data?: unknown; error?: unknown; errors?: unknown } | null | undefined;
  if (r?.error || (Array.isArray(r?.errors) && r.errors.length)) return { ok: false, code: extractErrorCode(r?.error ?? { errors: r?.errors }) };
  const value = r?.data ? pick(r.data) : null;
  if (value === null || value === undefined) return { ok: false, code: null };
  return { ok: true, data: value };
}

export async function orgQuery<T>(client: OrgGqlClient, query: DocumentNode, variables: Record<string, unknown> | undefined, pick: (d: GqlData) => T | null | undefined): Promise<OrgCallResult<T>> {
  try {
    return read(await client.query({ query, variables, context: CTX, errorPolicy: 'all', fetchPolicy: 'no-cache' }), pick);
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}

export async function orgMutate<T>(client: OrgGqlClient, mutation: DocumentNode, variables: Record<string, unknown>, pick: (d: GqlData) => T | null | undefined): Promise<OrgCallResult<T>> {
  try {
    return read(await client.mutate({ mutation, variables, context: CTX, errorPolicy: 'all', fetchPolicy: 'no-cache' }), pick);
  } catch (e) {
    return { ok: false, code: extractErrorCode(e) };
  }
}

/* Status tokens live in sessionStorage for the tab's session only (never localStorage, never logged). */
const KEY = (ref: string) => `orgapp:${ref}`;

export function saveStatusToken(reference: string, token: string): void {
  try {
    window.sessionStorage.setItem(KEY(reference), token);
    window.sessionStorage.setItem('orgapp:last', reference);
  } catch {
    /* storage blocked: the link in the email still works */
  }
}

export function loadStatusToken(reference: string): string | null {
  try {
    return window.sessionStorage.getItem(KEY(reference));
  } catch {
    return null;
  }
}

export function loadLastReference(): string | null {
  try {
    return window.sessionStorage.getItem('orgapp:last');
  } catch {
    return null;
  }
}

export function clearStatusToken(reference: string): void {
  try {
    window.sessionStorage.removeItem(KEY(reference));
    if (window.sessionStorage.getItem('orgapp:last') === reference) window.sessionStorage.removeItem('orgapp:last');
  } catch {
    /* ignore */
  }
}
