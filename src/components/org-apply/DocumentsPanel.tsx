'use client';

import { useRef, useState } from 'react';
import { FileText, Trash2 } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import {
  CONFIRM_ORG_APPLICATION_DOCUMENT,
  REMOVE_ORG_APPLICATION_DOCUMENT,
  REQUEST_ORG_APPLICATION_DOCUMENT_UPLOAD,
  type OrgApplicationDocument,
  type OrgApplicationStatusView,
  type OrgDocumentType,
  type OrgDocumentUploadTicket,
} from '@/services/gql/orgApplications';
import { DOC_TYPES, LIMITS, serverErrorKey, statusPanels, uploadOrgDocument } from '@/lib/orgApplication';
import { orgMutate } from '@/lib/orgApplicationClient';
import { INPUT_CLASS } from './OrgFormFields';
import { useOrgClient } from './useOrgClient';

/** Verified-badge documents: list, upload (PDF / JPEG / PNG, 10 MB, max 3) and remove. Lazy-loaded. */
export default function DocumentsPanel({ view, token, onView }: { view: OrgApplicationStatusView; token: string | null; onView: (v: OrgApplicationStatusView) => void }) {
  const t = useTranslations('orgApply.documents');
  const tErr = useTranslations('orgApply.errors');
  const fmt = useFormatter();
  const client = useOrgClient();
  const panels = statusPanels(view);
  const [docType, setDocType] = useState<OrgDocumentType>('REGISTRATION_CERTIFICATE');
  const [busy, setBusy] = useState<'upload' | string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const tok = token ?? undefined;

  const upload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError('errors.noFile');
      return;
    }
    setBusy('upload');
    setError(null);
    setNotice(null);
    const out = await uploadOrgDocument({
      file,
      docType,
      existingCount: view.documents.length,
      requestTicket: (v) =>
        orgMutate(client, REQUEST_ORG_APPLICATION_DOCUMENT_UPLOAD, { reference: view.reference, token: tok, ...v }, (d) => d.requestOrgApplicationDocumentUpload as OrgDocumentUploadTicket | null),
      confirm: (documentRef) =>
        orgMutate(client, CONFIRM_ORG_APPLICATION_DOCUMENT, { reference: view.reference, token: tok, documentRef }, (d) => d.confirmOrgApplicationDocument as OrgApplicationDocument | null),
    });
    setBusy(null);
    if (out.ok) {
      onView({ ...view, documents: [...view.documents.filter((d) => d.documentRef !== out.document.documentRef), out.document] });
      if (fileRef.current) fileRef.current.value = '';
      setNotice('uploaded');
    } else if (out.reason === 'file') setError(`errors.${out.file}`);
    else if (out.reason === 'transfer') setError('errors.transfer');
    else setError(`server:${serverErrorKey(out.code)}`);
  };

  const remove = async (doc: OrgApplicationDocument) => {
    setBusy(doc.documentRef);
    setError(null);
    setNotice(null);
    const res = await orgMutate(client, REMOVE_ORG_APPLICATION_DOCUMENT, { reference: view.reference, token: tok, documentRef: doc.documentRef }, (d) => d.removeOrgApplicationDocument as boolean | null);
    setBusy(null);
    if (res.ok && res.data) {
      onView({ ...view, documents: view.documents.filter((d) => d.documentRef !== doc.documentRef) });
      setNotice('removed');
    } else setError(`server:${serverErrorKey(res.ok ? null : res.code)}`);
  };

  return (
    <section aria-labelledby="org-docs-title" className="space-y-3 rounded-2xl border border-border-subtle bg-surface-default p-4">
      <h2 id="org-docs-title" className="text-lg font-semibold text-text-primary">{t('title')}</h2>
      <p className="text-sm text-text-secondary">{t('intro', { max: LIMITS.docMaxCount })}</p>

      {view.documents.length > 0 && (
        <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
          {view.documents.map((d) => (
            <li key={d.documentRef} className="flex items-center gap-3 p-3">
              <FileText className="size-5 shrink-0 text-text-secondary" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="break-all text-sm font-medium text-text-primary">{d.filename}</p>
                <p className="text-sm text-text-secondary">
                  {t(`types.${d.docType}`)} · {fmt.dateTime(new Date(d.uploadedAt), { dateStyle: 'medium' })}
                </p>
              </div>
              {view.canUploadDocuments && (
                <button type="button" onClick={() => remove(d)} disabled={busy !== null} aria-label={t('removeNamed', { name: d.filename })}
                  className="flex size-10 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-surface-subtle disabled:opacity-50">
                  <Trash2 className="size-5" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {view.canUploadDocuments && (
        panels.atDocLimit ? (
          <p className="text-sm text-text-secondary">{t('limitReached', { max: LIMITS.docMaxCount })}</p>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="org-doc-type" className="block text-sm font-medium text-text-primary">{t('typeLabel')}</label>
              <select id="org-doc-type" value={docType} onChange={(e) => setDocType(e.target.value as OrgDocumentType)} disabled={busy !== null} className={`${INPUT_CLASS} border-border-subtle`}>
                {DOC_TYPES.map((d) => (
                  <option key={d} value={d}>{t(`types.${d}`)}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="org-doc-file" className="block text-sm font-medium text-text-primary">{t('fileLabel')}</label>
              <input id="org-doc-file" ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" disabled={busy !== null}
                aria-describedby="org-doc-file-hint" className="block w-full text-base text-text-primary file:mr-3 file:rounded-full file:border-0 file:bg-surface-subtle file:px-4 file:py-2 file:text-sm file:font-semibold md:text-sm" />
              <p id="org-doc-file-hint" className="text-sm text-text-secondary">{t('fileHint', { mb: LIMITS.docMaxBytes / (1024 * 1024) })}</p>
            </div>
            <button type="button" onClick={upload} disabled={busy !== null}
              className="rounded-full bg-surface-brand px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">
              {busy === 'upload' ? t('uploading') : t('upload')}
            </button>
          </div>
        )
      )}

      <p role="alert" aria-live="assertive" className="text-sm text-text-danger">{error ? (error.startsWith('server:') ? tErr(error.slice(7)) : t(error)) : ''}</p>
      <p role="status" aria-live="polite" className="text-sm text-text-secondary">{notice ? t(`notices.${notice}`) : ''}</p>
    </section>
  );
}
