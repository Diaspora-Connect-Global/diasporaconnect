/**
 * Community / association applications: limits (mirroring contract v1 section 1; the server stays the
 * authority), client validation, server error-code mapping, upload checks and the upload flow.
 * Pure functions, no React.
 */
import type {
  OrgApplicationStatus,
  OrgApplicationStatusView,
  OrgDocumentType,
  OrgDocumentUploadTicket,
  OrgApplicationDocument,
} from '@/services/gql/orgApplications';

export const LIMITS = {
  nameMin: 3,
  nameMax: 80,
  cityMax: 80,
  descMin: 30,
  descMax: 600,
  descMaxUrls: 2,
  linkMax: 300,
  contactNameMin: 2,
  contactNameMax: 80,
  roleMin: 2,
  roleMax: 60,
  phoneMax: 20,
  docMaxBytes: 10 * 1024 * 1024,
  docMaxCount: 3,
} as const;

/** Honeypot field name (contract section 5). Must stay empty. */
// Deliberately meaningless: a name like "website" or "url" invites password managers and browser autofill to fill
// the trap, and the server then quietly drops a real person's application. The GraphQL field is still `website`.
export const HONEYPOT_NAME = 'hp_field_7';
/** Parked off-screen (NOT display:none, which many bots skip) and clipped to 1px. */
export const HONEYPOT_WRAPPER_STYLE = { position: 'absolute', left: '-10000px', top: 'auto', width: '1px', height: '1px', overflow: 'hidden' } as const;
/** Out of the tab order, no autofill, hidden from assistive tech. */
export const HONEYPOT_INPUT_PROPS = { type: 'text', name: HONEYPOT_NAME, tabIndex: -1, autoComplete: 'off' } as const;
/** The server accepts a form token only when it is at least 4 s old (and at most 2 h). */
export const FORM_TOKEN_MIN_AGE_MS = 4_000;
export const FORM_TOKEN_MAX_AGE_MS = 100 * 60_000; // refresh well inside the 2 h limit
/** Version of the collection notice shown on the form (the server stores what was accepted). */
export const PRIVACY_NOTICE_VERSION = '2026-12-01'; // the same string the gateway records with each application

/** v2: an account is required. What a screen shows before/after auth state is known. */
export function applyGate(ready: boolean, authed: boolean): 'wait' | 'signin' | 'content' {
  if (!ready) return 'wait';
  return authed ? 'content' : 'signin';
}

export const ORG_KINDS = ['COMMUNITY', 'ASSOCIATION'] as const;
export const DOC_TYPES: readonly OrgDocumentType[] = ['REGISTRATION_CERTIFICATE', 'CONSTITUTION', 'OFFICIAL_LETTER', 'OTHER'];
export const ALLOWED_DOC_MIMES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
const DOC_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png'];

export type OrgFormMode = 'submit' | 'edit';

export interface OrgFormValues {
  kind: 'COMMUNITY' | 'ASSOCIATION' | '';
  name: string;
  country: string;
  city: string;
  description: string;
  publicLink: string;
  contactName: string;
  contactRole: string;
  contactPhone: string;
  requestVerifiedBadge: boolean;
  privacyAccepted: boolean;
}

export const EMPTY_FORM: OrgFormValues = {
  kind: '',
  name: '',
  country: '',
  city: '',
  description: '',
  publicLink: '',
  contactName: '',
  contactRole: '',
  contactPhone: '',
  requestVerifiedBadge: false,
  privacyAccepted: false,
};

export type FieldKey = keyof OrgFormValues;
/** `code` is a key under `orgApply.validation.*`; min/max feed the message. */
export interface FieldError {
  code: 'required' | 'tooShort' | 'tooLong' | 'invalidUrl' | 'invalidPhone' | 'tooManyUrls' | 'privacyRequired';
  min?: number;
  max?: number;
}
export type FormErrors = Partial<Record<FieldKey, FieldError>>;

/** Field order on screen: focus moves to the first of these that has an error. */
export const FIELD_ORDER: readonly FieldKey[] = [
  'kind', 'name', 'country', 'city', 'description', 'publicLink',
  'contactName', 'contactRole', 'contactPhone', 'requestVerifiedBadge', 'privacyAccepted',
];

export function normalizePhone(raw: string): string {
  return raw.replace(/[\s().-]/g, '');
}

/** One https URL, no credentials, within the limit. */
export function isHttpsUrl(raw: string): boolean {
  if (raw.length > LIMITS.linkMax) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.');
  } catch {
    return false;
  }
}

export function countUrls(text: string): number {
  return (text.match(/(?:https?:\/\/|www\.)\S+/gi) ?? []).length;
}

function lengthError(value: string, min: number, max: number): FieldError | undefined {
  if (value.length === 0) return { code: 'required' };
  if (value.length < min) return { code: 'tooShort', min };
  if (value.length > max) return { code: 'tooLong', max };
  return undefined;
}

export function validateOrgForm(values: OrgFormValues, mode: OrgFormMode = 'submit'): FormErrors {
  const errors: FormErrors = {};
  const set = (key: FieldKey, err: FieldError | undefined) => {
    if (err) errors[key] = err;
  };
  const v = {
    ...values,
    name: values.name.trim(),
    city: values.city.trim(),
    description: values.description.trim(),
    publicLink: values.publicLink.trim(),
    contactName: values.contactName.trim(),
    contactRole: values.contactRole.trim(),
    contactPhone: normalizePhone(values.contactPhone.trim()),
  };

  if (mode === 'submit' && !v.kind) set('kind', { code: 'required' });
  set('name', lengthError(v.name, LIMITS.nameMin, LIMITS.nameMax));
  if (!v.country) set('country', { code: 'required' });
  if (v.city.length > LIMITS.cityMax) set('city', { code: 'tooLong', max: LIMITS.cityMax });
  const desc = lengthError(v.description, LIMITS.descMin, LIMITS.descMax);
  if (desc) set('description', desc);
  else if (countUrls(v.description) > LIMITS.descMaxUrls) set('description', { code: 'tooManyUrls', max: LIMITS.descMaxUrls });
  if (v.publicLink && !isHttpsUrl(v.publicLink)) set('publicLink', { code: 'invalidUrl' });
  set('contactName', lengthError(v.contactName, LIMITS.contactNameMin, LIMITS.contactNameMax));
  set('contactRole', lengthError(v.contactRole, LIMITS.roleMin, LIMITS.roleMax));
  if (v.contactPhone && (!/^\+[1-9]\d{6,18}$/.test(v.contactPhone) || v.contactPhone.length > LIMITS.phoneMax)) {
    set('contactPhone', { code: 'invalidPhone' });
  }
  if (mode === 'submit' && !values.privacyAccepted) set('privacyAccepted', { code: 'privacyRequired' });
  return errors;
}

export function firstErrorField(errors: FormErrors): FieldKey | null {
  return FIELD_ORDER.find((k) => errors[k]) ?? null;
}

/** Trimmed values, empty optionals as null, phone normalised. */
export function toSubmitFields(values: OrgFormValues) {
  const opt = (s: string) => (s.trim() ? s.trim() : null);
  return {
    name: values.name.trim(),
    country: values.country,
    city: opt(values.city),
    description: values.description.trim(),
    publicLink: opt(values.publicLink),
    contactName: values.contactName.trim(),
    contactRole: values.contactRole.trim(),
    contactPhone: opt(normalizePhone(values.contactPhone.trim())),
    requestVerifiedBadge: values.requestVerifiedBadge,
  };
}

/**
 * Edit form → UpdateOrgApplicationInput. Contract §7: null = unchanged, "" = clear. The edit form always sends the
 * whole form, so an optional the user emptied must be "" (clear), never null (which would keep the old value).
 */
export function toUpdateFields(values: OrgFormValues) {
  const base = toSubmitFields(values);
  return {
    ...base,
    city: base.city ?? '',
    publicLink: base.publicLink ?? '',
    contactPhone: base.contactPhone ?? '',
  };
}

/* ------------------------------------------------------------------ */
/* Server errors                                                       */
/* ------------------------------------------------------------------ */

export const KNOWN_ERROR_CODES = [
  'UNAUTHENTICATED', 'ACCOUNT_EMAIL_NOT_VERIFIED', 'NOT_ENABLED', 'NAME_TAKEN', 'OPEN_APPLICATION_EXISTS', 'EMAIL_NOT_ALLOWED', 'BLOCKED', 'RATE_LIMITED',
  'INVALID_FORM_TOKEN', 'ALREADY_DECIDED', 'VALIDATION_FAILED',
  'DOCUMENT_LIMIT', 'NOT_FOUND',
] as const;

/** Pull the contract `extensions.code` out of an Apollo error / result / plain object. Unknown -> null. */
/**
 * The gateway's auth guard answers a signed-out / expired session with the message "Authentication required"
 * but extensions.code INTERNAL_SERVER_ERROR (gateway-wide behaviour). Treat that as UNAUTHENTICATED so the form
 * sends the person to sign in instead of showing a generic error.
 */
const AUTH_REQUIRED_MESSAGE = /^(authentication required|unauthorized)$/i;
/** The gateway's throttler (submit is limited per hour) reaches the client as INTERNAL_SERVER_ERROR with this message. */
const RATE_LIMIT_MESSAGE = /too many requests/i;

export function extractErrorCode(err: unknown): string | null {
  const e = err as {
    errors?: Array<{ message?: unknown; extensions?: { code?: unknown } }>;
    graphQLErrors?: Array<{ message?: unknown; extensions?: { code?: unknown } }>;
    message?: unknown;
    extensions?: { code?: unknown };
    error?: unknown;
  } | null | undefined;
  if (!e) return null;
  const list = e.errors ?? e.graphQLErrors;
  const authFailure = list?.some((x) => typeof x?.message === 'string' && AUTH_REQUIRED_MESSAGE.test(x.message.trim()))
    || (typeof e.message === 'string' && AUTH_REQUIRED_MESSAGE.test(e.message.trim()));
  if (authFailure) return 'UNAUTHENTICATED';
  const rateLimited = list?.some((x) => typeof x?.message === 'string' && RATE_LIMIT_MESSAGE.test(x.message))
    || (typeof e.message === 'string' && RATE_LIMIT_MESSAGE.test(e.message));
  if (rateLimited) return 'RATE_LIMITED';
  const code = list?.find((x) => typeof x?.extensions?.code === 'string')?.extensions?.code ?? e.extensions?.code;
  if (typeof code === 'string') return code;
  return e.error ? extractErrorCode(e.error) : null;
}

/** Key under `orgApply.errors.*`. BLOCKED shares the generic "can't accept" text on purpose. */
export function serverErrorKey(code: string | null | undefined): string {
  switch (code) {
    case 'NOT_ENABLED': return 'notEnabled';
    case 'NAME_TAKEN': return 'nameTaken';
    case 'OPEN_APPLICATION_EXISTS': return 'openApplicationExists';
    case 'EMAIL_NOT_ALLOWED': return 'emailNotAllowed';
    case 'BLOCKED': return 'cannotAccept';
    case 'RATE_LIMITED': return 'rateLimited';
    case 'INVALID_FORM_TOKEN': return 'invalidFormToken';
    case 'UNAUTHENTICATED': return 'unauthenticated';
    case 'ACCOUNT_EMAIL_NOT_VERIFIED': return 'accountEmailNotVerified';
    case 'ALREADY_DECIDED': return 'alreadyDecided';
    case 'VALIDATION_FAILED': return 'validationFailed';
    case 'DOCUMENT_LIMIT': return 'documentLimit';
    case 'NOT_FOUND': return 'notFound';
    default: return 'generic';
  }
}

/** Which field a server code points at (so focus and the message land there). */
export function serverErrorField(code: string | null | undefined): FieldKey | null {
  if (code === 'NAME_TAKEN') return 'name';
  return null;
}

/** Milliseconds to wait before a form token of this age is accepted (0 = usable now), or -1 = too old, refetch. */
export function formTokenWait(fetchedAt: number, now: number): number {
  const age = now - fetchedAt;
  if (age > FORM_TOKEN_MAX_AGE_MS) return -1;
  return Math.max(0, FORM_TOKEN_MIN_AGE_MS + 250 - age);
}

/* ------------------------------------------------------------------ */
/* Status view state                                                   */
/* ------------------------------------------------------------------ */

export const STATUS_STEPS: readonly OrgApplicationStatus[] = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED'];

export function isOpenStatus(s: OrgApplicationStatus): boolean {
  return s === 'SUBMITTED' || s === 'UNDER_REVIEW' || s === 'CHANGES_REQUESTED';
}

/** What the status screen should offer, derived only from the server's flags and status. */
export function statusPanels(view: OrgApplicationStatusView) {
  const showNote = (view.status === 'CHANGES_REQUESTED' || view.status === 'REJECTED') && !!view.decisionNote;
  return {
    showNote,
    showEdit: view.canEdit && view.status === 'CHANGES_REQUESTED',
    showWithdraw: view.canWithdraw,
    showDocuments: view.canUploadDocuments || (view.requestVerifiedBadge && view.documents.length > 0),
    canUpload: view.canUploadDocuments && view.documents.length < LIMITS.docMaxCount,
    atDocLimit: view.documents.length >= LIMITS.docMaxCount,
    createdPath: view.status === 'APPROVED' && view.createdEntity ? entityPath(view.createdEntity.kind, view.createdEntity.id) : null,
    terminal: !isOpenStatus(view.status),
  };
}

/** Route for a created organisation. The id is only ever used inside the href. */
export function entityPath(kind: 'COMMUNITY' | 'ASSOCIATION', id: string): string | null {
  if (!/^[0-9a-zA-Z-]{8,64}$/.test(id)) return null;
  return `/${kind === 'COMMUNITY' ? 'community' : 'association'}/${encodeURIComponent(id)}`;
}

/** A reference looks like ORG-XXXXXXXX; anything else from a URL is ignored. */
export function cleanReference(raw: string | null | undefined): string | null {
  const r = (raw ?? '').trim().toUpperCase();
  return /^ORG-[0-9A-Z]{6,16}$/.test(r) ? r : null;
}

/* ------------------------------------------------------------------ */
/* Documents                                                           */
/* ------------------------------------------------------------------ */

export type DocFileError = 'limit' | 'type' | 'tooBig' | 'empty';

export function validateDocumentFile(
  file: { name: string; type: string; size: number },
  existingCount: number,
): DocFileError | null {
  if (existingCount >= LIMITS.docMaxCount) return 'limit';
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!(ALLOWED_DOC_MIMES as readonly string[]).includes(file.type) || !DOC_EXTENSIONS.includes(ext)) return 'type';
  if (file.size <= 0) return 'empty';
  if (file.size > LIMITS.docMaxBytes) return 'tooBig';
  return null;
}

/** Base name only, no control characters, bounded, extension kept. */
export function safeFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'document';
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, '').trim() || 'document';
  if (clean.length <= 120) return clean;
  const dot = clean.lastIndexOf('.');
  const ext = dot > 0 && clean.length - dot <= 6 ? clean.slice(dot) : '';
  return clean.slice(0, 120 - ext.length) + ext;
}

function isSafeUploadUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'));
  } catch {
    return false;
  }
}

export type OrgCallResult<T> = { ok: true; data: T } | { ok: false; code: string | null };

export interface UploadDeps {
  file: File | { name: string; type: string; size: number };
  docType: OrgDocumentType;
  existingCount: number;
  requestTicket: (v: { docType: OrgDocumentType; filename: string; mime: string; sizeBytes: number }) => Promise<OrgCallResult<OrgDocumentUploadTicket>>;
  confirm: (documentRef: string) => Promise<OrgCallResult<OrgApplicationDocument>>;
  fetchImpl?: typeof fetch;
}

export type UploadOutcome =
  | { ok: true; document: OrgApplicationDocument }
  | { ok: false; reason: 'file'; file: DocFileError }
  | { ok: false; reason: 'server'; code: string | null }
  | { ok: false; reason: 'transfer' };

/**
 * ticket -> PUT the bytes to the signed URL with the headers the server named -> confirm.
 * The storage URL gets no cookies and no referrer.
 */
export async function uploadOrgDocument(deps: UploadDeps): Promise<UploadOutcome> {
  const bad = validateDocumentFile(deps.file, deps.existingCount);
  if (bad) return { ok: false, reason: 'file', file: bad };
  const ticket = await deps.requestTicket({
    docType: deps.docType,
    filename: safeFilename(deps.file.name),
    mime: deps.file.type,
    sizeBytes: deps.file.size,
  });
  if (!ticket.ok) return { ok: false, reason: 'server', code: ticket.code };
  if (!isSafeUploadUrl(ticket.data.uploadUrl)) return { ok: false, reason: 'transfer' };
  const headers: Record<string, string> = {};
  for (const h of ticket.data.requiredHeaders) headers[h.name] = h.value;
  try {
    const res = await (deps.fetchImpl ?? fetch)(ticket.data.uploadUrl, {
      method: 'PUT',
      headers,
      body: deps.file as File,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok) return { ok: false, reason: 'transfer' };
  } catch {
    return { ok: false, reason: 'transfer' };
  }
  const confirmed = await deps.confirm(ticket.data.documentRef);
  if (!confirmed.ok) return { ok: false, reason: 'server', code: confirmed.code };
  return { ok: true, document: confirmed.data };
}
