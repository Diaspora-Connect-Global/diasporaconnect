import { expect, test } from '@playwright/test';
import {
  EMPTY_FORM,
  applyGate,
  HONEYPOT_INPUT_PROPS,
  HONEYPOT_WRAPPER_STYLE,
  LIMITS,
  cleanReference,
  entityPath,
  extractErrorCode,
  firstErrorField,
  formTokenWait,
  safeFilename,
  serverErrorField,
  serverErrorKey,
  statusPanels,
  toSubmitFields,
  toUpdateFields,
  uploadOrgDocument,
  validateDocumentFile,
  validateOrgForm,
  type OrgFormValues,
} from '../../src/lib/orgApplication';
import { orgMutate, orgQuery } from '../../src/lib/orgApplicationClient';
import type { OrgApplicationStatusView } from '../../src/services/gql/orgApplications';

const good: OrgFormValues = {
  ...EMPTY_FORM,
  kind: 'COMMUNITY',
  name: 'Ghana Union Berlin',
  country: 'GH',
  description: 'A community for Ghanaians living in Berlin: events, newcomer help and cultural evenings.',
  contactName: 'Ama Mensah',
  contactRole: 'Chair',
  privacyAccepted: true,
};

test('a complete form has no errors; limits mirror the contract', () => {
  expect(validateOrgForm(good)).toEqual({});
  expect(LIMITS).toMatchObject({ nameMin: 3, nameMax: 80, descMin: 30, descMax: 600, linkMax: 300, docMaxCount: 3 });
});

test('required fields, lengths, https link, phone, URL count, privacy', () => {
  const e = validateOrgForm({ ...EMPTY_FORM });
  expect(Object.keys(e).sort()).toEqual(['contactName', 'contactRole', 'country', 'description', 'kind', 'name', 'privacyAccepted']);
  expect(validateOrgForm({ ...good, name: 'ab' }).name).toEqual({ code: 'tooShort', min: 3 });
  expect(validateOrgForm({ ...good, name: 'x'.repeat(81) }).name).toEqual({ code: 'tooLong', max: 80 });
  expect(validateOrgForm({ ...good, name: '   ab   ' }).name?.code).toBe('tooShort'); // trimmed
  expect(validateOrgForm({ ...good, description: 'too short' }).description?.code).toBe('tooShort');
  expect(validateOrgForm({ ...good, description: 'x'.repeat(601) }).description?.code).toBe('tooLong');
  expect(validateOrgForm({ ...good, description: good.description + ' https://a.org https://b.org https://c.org' }).description?.code).toBe('tooManyUrls');
  expect(validateOrgForm({ ...good, publicLink: 'http://insecure.org' }).publicLink?.code).toBe('invalidUrl');
  expect(validateOrgForm({ ...good, publicLink: 'https://u:p@evil.org' }).publicLink?.code).toBe('invalidUrl');
  expect(validateOrgForm({ ...good, publicLink: 'https://' + 'a'.repeat(300) + '.org' }).publicLink?.code).toBe('invalidUrl');
  expect(validateOrgForm({ ...good, publicLink: 'https://facebook.com/group' }).publicLink).toBeUndefined();
  expect(validateOrgForm({ ...good, contactPhone: '0201234567' }).contactPhone?.code).toBe('invalidPhone');
  expect(validateOrgForm({ ...good, contactPhone: '+233 20 123 4567' }).contactPhone).toBeUndefined();
  expect(validateOrgForm({ ...good, privacyAccepted: false }).privacyAccepted?.code).toBe('privacyRequired');
});

test('edit mode ignores kind and the privacy box', () => {
  expect(validateOrgForm({ ...good, kind: '', privacyAccepted: false }, 'edit')).toEqual({});
});

test('first error follows the on-screen order (for focus)', () => {
  const e = validateOrgForm({ ...good, contactPhone: 'bad', name: '' });
  expect(firstErrorField(e)).toBe('name');
  expect(firstErrorField({})).toBeNull();
});

test('submit fields are trimmed, empty optionals become null, phone is normalised', () => {
  const f = toSubmitFields({ ...good, name: '  Ghana Union  ', city: ' ', publicLink: '', contactPhone: '+233 (20) 123-4567', requestVerifiedBadge: true });
  expect(f).toMatchObject({ name: 'Ghana Union', city: null, publicLink: null, contactPhone: '+233201234567', requestVerifiedBadge: true });
});

test('edit fields send "" (clear) for emptied optionals, never null (= unchanged)', () => {
  const f = toUpdateFields({ ...good, city: ' ', publicLink: '', contactPhone: '' });
  expect(f).toMatchObject({ city: '', publicLink: '', contactPhone: '' });
  expect(Object.values(f)).not.toContain(null);
  const kept = toUpdateFields({ ...good, city: 'Accra', contactPhone: '+233 20 123 4567' });
  expect(kept).toMatchObject({ city: 'Accra', contactPhone: '+233201234567' });
});

test('server error codes map to friendly keys; BLOCKED is the generic refusal', () => {
  const pairs: Array<[string, string]> = [
    ['NAME_TAKEN', 'nameTaken'], ['OPEN_APPLICATION_EXISTS', 'openApplicationExists'], ['EMAIL_NOT_ALLOWED', 'emailNotAllowed'],
    ['BLOCKED', 'cannotAccept'], ['RATE_LIMITED', 'rateLimited'], ['INVALID_FORM_TOKEN', 'invalidFormToken'],
    ['NOT_ENABLED', 'notEnabled'], ['VALIDATION_FAILED', 'validationFailed'], ['UNAUTHENTICATED', 'unauthenticated'], ['ACCOUNT_EMAIL_NOT_VERIFIED', 'accountEmailNotVerified'],
    ['ALREADY_DECIDED', 'alreadyDecided'], ['DOCUMENT_LIMIT', 'documentLimit'], ['NOT_FOUND', 'notFound'],
  ];
  for (const [code, key] of pairs) expect(serverErrorKey(code)).toBe(key);
  expect(serverErrorKey('SOMETHING_NEW')).toBe('generic');
  expect(serverErrorKey(null)).toBe('generic');
  expect(serverErrorField('NAME_TAKEN')).toBe('name');
  expect(serverErrorField('RATE_LIMITED')).toBeNull();
});

test('the gateway auth failure (INTERNAL_SERVER_ERROR + "Authentication required") counts as UNAUTHENTICATED', () => {
  // Exact shape the live gateway returned for a signed-out call (2026-12-01).
  const live = { errors: [{ message: 'Authentication required', path: ['orgApplicationFormToken'], extensions: { code: 'INTERNAL_SERVER_ERROR' } }] };
  expect(extractErrorCode(live)).toBe('UNAUTHENTICATED');
  expect(extractErrorCode({ graphQLErrors: [{ message: 'Unauthorized', extensions: { code: 'INTERNAL_SERVER_ERROR' } }] })).toBe('UNAUTHENTICATED');
  // A real server error with another message stays what it is.
  expect(extractErrorCode({ errors: [{ message: 'Something went wrong', extensions: { code: 'INTERNAL_SERVER_ERROR' } }] })).toBe('INTERNAL_SERVER_ERROR');
});

test('error codes come out of Apollo-shaped errors and results', () => {
  expect(extractErrorCode({ errors: [{ extensions: { code: 'NAME_TAKEN' } }] })).toBe('NAME_TAKEN');
  expect(extractErrorCode({ graphQLErrors: [{ extensions: { code: 'BLOCKED' } }] })).toBe('BLOCKED');
  expect(extractErrorCode({ error: { errors: [{ extensions: { code: 'RATE_LIMITED' } }] } })).toBe('RATE_LIMITED');
  // The throttler's 429 arrives as INTERNAL_SERVER_ERROR: show "too many attempts", not "try again".
  expect(extractErrorCode({ errors: [{ message: 'ThrottlerException: Too Many Requests', extensions: { code: 'INTERNAL_SERVER_ERROR' } }] })).toBe('RATE_LIMITED');
  expect(extractErrorCode(new Error('Too Many Requests'))).toBe('RATE_LIMITED');
  expect(extractErrorCode(new Error('Failed to fetch'))).toBeNull();
  expect(extractErrorCode(null)).toBeNull();
});

test('form token: wait until 4 s old, refetch when too old', () => {
  expect(formTokenWait(1000, 1000)).toBeGreaterThanOrEqual(4000);
  expect(formTokenWait(1000, 1000 + 10_000)).toBe(0);
  expect(formTokenWait(0, 101 * 60_000)).toBe(-1);
});

test('references from the URL are sanity-checked', () => {
  expect(cleanReference('org-7k3d9qxm')).toBe('ORG-7K3D9QXM');
  expect(cleanReference('<script>')).toBeNull();
  expect(cleanReference(null)).toBeNull();
});

test('entity links are routes built from the id; odd ids give no link', () => {
  expect(entityPath('COMMUNITY', '3f2a9c1e-7b6d-4e0a-9d51-0a1b2c3d4e5f')).toBe('/community/3f2a9c1e-7b6d-4e0a-9d51-0a1b2c3d4e5f');
  expect(entityPath('ASSOCIATION', 'abcdef123456')).toBe('/association/abcdef123456');
  expect(entityPath('COMMUNITY', '../admin')).toBeNull();
  expect(entityPath('COMMUNITY', 'javascript:alert(1)')).toBeNull();
});

test('document file checks: type, size, count, empty', () => {
  const f = (name: string, type: string, size: number) => ({ name, type, size });
  expect(validateDocumentFile(f('a.pdf', 'application/pdf', 1000), 0)).toBeNull();
  expect(validateDocumentFile(f('a.JPG', 'image/jpeg', 1000), 2)).toBeNull();
  expect(validateDocumentFile(f('a.png', 'image/png', 1000), 3)).toBe('limit');
  expect(validateDocumentFile(f('a.exe', 'application/pdf', 1000), 0)).toBe('type');
  expect(validateDocumentFile(f('a.pdf', 'text/html', 1000), 0)).toBe('type');
  expect(validateDocumentFile(f('a.pdf', 'application/pdf', LIMITS.docMaxBytes + 1), 0)).toBe('tooBig');
  expect(validateDocumentFile(f('a.pdf', 'application/pdf', LIMITS.docMaxBytes), 0)).toBeNull();
  expect(validateDocumentFile(f('a.pdf', 'application/pdf', 0), 0)).toBe('empty');
  expect(safeFilename('C:\\fakepath\\../../my\u0000 file.pdf')).toBe('my file.pdf');
  expect(safeFilename('x'.repeat(300) + '.pdf').length).toBeLessThanOrEqual(120);
  expect(safeFilename('x'.repeat(300) + '.pdf').endsWith('.pdf')).toBe(true);
});

const file = { name: 'cert.pdf', type: 'application/pdf', size: 2048 };
const ticket = { documentRef: 'doc_abc', uploadUrl: 'https://storage.example/upload?sig=1', requiredHeaders: [{ name: 'Content-Type', value: 'application/pdf' }, { name: 'x-goog-content-length-range', value: '0,10485760' }], expiresAt: '2026-12-01T10:00:00Z' };
const doc = { documentRef: 'doc_abc', docType: 'CONSTITUTION' as const, filename: 'cert.pdf', uploadedAt: '2026-12-01T09:00:00Z' };

test('upload flow: ticket -> PUT with the required headers (no cookies, no referrer) -> confirm', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return { ok: true } as Response;
  }) as unknown as typeof fetch;
  const order: string[] = [];
  const out = await uploadOrgDocument({
    file, docType: 'CONSTITUTION', existingCount: 0, fetchImpl,
    requestTicket: async (v) => { order.push('ticket'); expect(v).toEqual({ docType: 'CONSTITUTION', filename: 'cert.pdf', mime: 'application/pdf', sizeBytes: 2048 }); return { ok: true, data: ticket }; },
    confirm: async (ref) => { order.push('confirm'); expect(ref).toBe('doc_abc'); return { ok: true, data: doc }; },
  });
  expect(out).toEqual({ ok: true, document: doc });
  expect(order).toEqual(['ticket', 'confirm']);
  expect(calls).toHaveLength(1);
  expect(calls[0].url).toBe(ticket.uploadUrl);
  expect(calls[0].init.method).toBe('PUT');
  expect(calls[0].init.headers).toEqual({ 'Content-Type': 'application/pdf', 'x-goog-content-length-range': '0,10485760' });
  expect(calls[0].init.credentials).toBe('omit');
  expect(calls[0].init.referrerPolicy).toBe('no-referrer');
});

test('upload flow: bad file never asks for a ticket; failed PUT never confirms; server codes surface', async () => {
  let asked = 0;
  const base = { docType: 'OTHER' as const, existingCount: 0, requestTicket: async () => { asked++; return { ok: true as const, data: ticket }; }, confirm: async () => ({ ok: true as const, data: doc }) };
  expect(await uploadOrgDocument({ ...base, file: { name: 'a.exe', type: 'application/pdf', size: 5 } })).toEqual({ ok: false, reason: 'file', file: 'type' });
  expect(asked).toBe(0);

  let confirmed = 0;
  const failPut = (async () => ({ ok: false }) as Response) as unknown as typeof fetch;
  expect(await uploadOrgDocument({ ...base, file, fetchImpl: failPut, confirm: async () => { confirmed++; return { ok: true as const, data: doc }; } })).toEqual({ ok: false, reason: 'transfer' });
  const throwPut = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
  expect(await uploadOrgDocument({ ...base, file, fetchImpl: throwPut, confirm: async () => { confirmed++; return { ok: true as const, data: doc }; } })).toEqual({ ok: false, reason: 'transfer' });
  expect(confirmed).toBe(0);

  const limit = await uploadOrgDocument({ ...base, file, requestTicket: async () => ({ ok: false as const, code: 'DOCUMENT_LIMIT' }) });
  expect(limit).toEqual({ ok: false, reason: 'server', code: 'DOCUMENT_LIMIT' });

  // a ticket pointing at a non-https, non-local URL is refused
  const insecure = await uploadOrgDocument({ ...base, file, requestTicket: async () => ({ ok: true as const, data: { ...ticket, uploadUrl: 'http://evil.example/x' } }), fetchImpl: failPut });
  expect(insecure).toEqual({ ok: false, reason: 'transfer' });
});

test('Apollo errorPolicy "all": a refusal that RESOLVES is never reported as success', async () => {
  const refused = { mutate: async () => ({ data: null, error: { errors: [{ extensions: { code: 'NAME_TAKEN' } }] } }), query: async () => ({}) };
  const r = await orgMutate(refused, {} as never, {}, (d) => d.submitOrgApplication);
  expect(r).toEqual({ ok: false, code: 'NAME_TAKEN' });
  // data AND errors together (partial) is still a refusal
  const partial = { mutate: async () => ({ data: { submitOrgApplication: { reference: 'ORG-1' } }, error: { errors: [{ extensions: { code: 'BLOCKED' } }] } }), query: async () => ({}) };
  expect(await orgMutate(partial, {} as never, {}, (d) => d.submitOrgApplication)).toEqual({ ok: false, code: 'BLOCKED' });
  const ok = { mutate: async () => ({ data: { submitOrgApplication: { reference: 'ORG-1' } } }), query: async () => ({}) };
  expect(await orgMutate(ok, {} as never, {}, (d) => d.submitOrgApplication)).toEqual({ ok: true, data: { reference: 'ORG-1' } });
  const thrown = { mutate: async () => { throw new Error('network'); }, query: async () => ({}) };
  expect(await orgMutate(thrown, {} as never, {}, (d) => d.x)).toEqual({ ok: false, code: null });
  const nullView = { mutate: async () => ({}), query: async () => ({ data: { orgApplicationStatus: null } }) };
  expect(await orgQuery(nullView, {} as never, {}, (d) => d.orgApplicationStatus)).toEqual({ ok: false, code: null });
});

test('every call is silent and bypasses the persisted Apollo cache (tokens and personal details)', async () => {
  const seen: Array<Record<string, unknown>> = [];
  const c = {
    mutate: async (o: Record<string, unknown>) => { seen.push(o); return { data: { a: true } }; },
    query: async (o: Record<string, unknown>) => { seen.push(o); return { data: { a: true } }; },
  };
  await orgMutate(c, {} as never, {}, (d) => d.a);
  await orgQuery(c, {} as never, { token: 't' }, (d) => d.a);
  expect(seen).toHaveLength(2);
  for (const o of seen) {
    expect(o.context).toEqual({ silentErrors: true });
    expect(o.fetchPolicy).toBe('no-cache');
    expect(o.errorPolicy).toBe('all');
  }
});

test('honeypot: a meaningless name autofill won\'t fill, off-screen (not display:none), out of tab order, no autofill', () => {
  expect(HONEYPOT_INPUT_PROPS).toMatchObject({ name: 'hp_field_7', tabIndex: -1, autoComplete: 'off' });
  expect(HONEYPOT_INPUT_PROPS.name).not.toMatch(/web|url|site|name|mail|phone|company|address/i);
  expect(HONEYPOT_WRAPPER_STYLE.left).toBe('-10000px');
  expect(HONEYPOT_WRAPPER_STYLE.position).toBe('absolute');
  expect(JSON.stringify(HONEYPOT_WRAPPER_STYLE)).not.toContain('none');
});

const view = (over: Partial<OrgApplicationStatusView>): OrgApplicationStatusView => ({
  reference: 'ORG-7K3D9QXM', kind: 'COMMUNITY', status: 'SUBMITTED', name: 'Ghana Union Berlin', country: 'GH', description: 'd'.repeat(40),
  contactName: 'Ama', contactRole: 'Chair', contactEmail: 'ama@example.org', requestVerifiedBadge: false, documents: [],
  verifiedBadgeGranted: false, canEdit: false, canWithdraw: true, canUploadDocuments: false, ...over,
});

test('status view states', () => {
  const submitted = statusPanels(view({ status: 'SUBMITTED' }));
  expect(submitted).toMatchObject({ showEdit: false, showWithdraw: true, showDocuments: false, terminal: false, showNote: false });

  const changes = statusPanels(view({ status: 'CHANGES_REQUESTED', canEdit: true, decisionNote: 'Please add a link.' }));
  expect(changes).toMatchObject({ showEdit: true, showNote: true, terminal: false });
  // edit is only offered when the server says so
  expect(statusPanels(view({ status: 'CHANGES_REQUESTED', canEdit: false })).showEdit).toBe(false);

  const rejected = statusPanels(view({ status: 'REJECTED', decisionNote: 'Not enough information.', canWithdraw: false }));
  expect(rejected).toMatchObject({ showNote: true, showWithdraw: false, terminal: true });
  expect(statusPanels(view({ status: 'REJECTED' })).showNote).toBe(false); // no note, nothing to show

  const badge = statusPanels(view({ requestVerifiedBadge: true, canUploadDocuments: true, documents: [] }));
  expect(badge).toMatchObject({ showDocuments: true, canUpload: true, atDocLimit: false });
  const full = statusPanels(view({ requestVerifiedBadge: true, canUploadDocuments: true, documents: [doc, { ...doc, documentRef: 'b' }, { ...doc, documentRef: 'c' }] }));
  expect(full).toMatchObject({ canUpload: false, atDocLimit: true });

  const approved = statusPanels(view({ status: 'APPROVED', canWithdraw: false, createdEntity: { kind: 'ASSOCIATION', id: 'abcdef123456', name: 'X' } }));
  expect(approved.createdPath).toBe('/association/abcdef123456');
  expect(approved.terminal).toBe(true);
});

// ---- contract v2: an account is required -------------------------------------------------------------
import { readFileSync } from 'node:fs';
import { FIELD_ORDER } from '../../src/lib/orgApplication';
import * as docs from '../../src/services/gql/orgApplications';

const src = (p: string) => readFileSync(`${process.cwd()}/src/${p}`, 'utf8');
const body = (d: unknown) => (d as { loc: { source: { body: string } } }).loc.source.body;

test('signed-out /apply shows the sign-in prompt, never the form', () => {
  expect(applyGate(false, false)).toBe('wait'); // nothing flashes before the stored session is read
  expect(applyGate(true, false)).toBe('signin');
  expect(applyGate(true, true)).toBe('content');
  const form = src('components/org-apply/ApplyForm.tsx');
  // Signed-out visitors get the /apply landing (what applying involves + sign in / create account).
  expect(form).toContain("gate === 'signin') return <ApplyIntro");
  expect(form.indexOf("gate === 'signin'")).toBeLessThan(form.indexOf('<OrgFormFields'));
  const status = src('components/org-apply/StatusPage.tsx');
  expect(status).toContain("gate === 'signin') return <SignInPrompt");
});

test('there is no contact-email input; the account email is shown read-only', () => {
  expect(FIELD_ORDER as readonly string[]).not.toContain('contactEmail');
  expect(Object.keys(EMPTY_FORM)).not.toContain('contactEmail');
  expect(Object.keys(toSubmitFields(good))).not.toContain('contactEmail');
  expect(src('components/org-apply/OrgFormFields.tsx')).not.toMatch(/type="email"/);
  expect(body(docs.SUBMIT_ORG_APPLICATION)).not.toContain('contactEmail');
});

test('no token arguments or removed operations anywhere in the applicant documents', () => {
  for (const [name, d] of Object.entries(docs)) {
    if (typeof d !== 'object' || d === null || !('loc' in d)) continue;
    const b = body(d);
    expect(b.replace('orgApplicationFormToken', '').replace('OrgApplicationFormToken', ''), name).not.toMatch(/\$token|token:/i);
    expect(b, name).not.toContain('contactEmailMasked');
    expect(b, name).not.toContain('emailVerificationRequired');
  }
  expect('CONFIRM_ORG_APPLICATION_EMAIL' in docs).toBe(false);
  expect('RESEND_ORG_APPLICATION_VERIFICATION' in docs).toBe(false);
  expect(body(docs.ORG_APPLICATION_STATUS)).toContain('orgApplicationStatus(reference: $reference)');
});
