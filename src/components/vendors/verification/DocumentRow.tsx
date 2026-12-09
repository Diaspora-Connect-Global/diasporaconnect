'use client';

import { useId, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useLocale, useTranslations } from 'next-intl';
import { CheckCircle2, CircleDashed, Clock, FileText, Loader2, UploadCloud, XCircle, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';

import {
  REQUEST_VENDOR_DOCUMENT_UPLOAD,
  SUBMIT_VENDOR_DOCUMENT,
  type VendorDocument,
  type VendorDocumentStatus,
  type VendorDocumentUploadTicket,
} from '@/services/gql/vendorVerification';
import { cn } from '@/lib/utils';

import { serverMessage } from '../lib';
import { VENDOR_BTN_PRIMARY, VENDOR_BTN_SECONDARY } from '../shell/vendorUi';
import { DOC_KEY, DOC_STATUS_KEY, canUpload, documentFileProblem } from './documents';

const BADGE: Record<VendorDocumentStatus, { icon: LucideIcon; tone: string }> = {
  NOT_SUBMITTED: { icon: CircleDashed, tone: 'bg-surface-subtle text-text-secondary' },
  IN_REVIEW: { icon: Clock, tone: 'bg-surface-info text-text-info' },
  APPROVED: { icon: CheckCircle2, tone: 'bg-surface-success text-text-success' },
  REJECTED: { icon: XCircle, tone: 'bg-surface-danger text-text-danger' },
};

type Phase = 'idle' | 'preparing' | 'uploading' | 'saving';

/** One document type: status, the file on record, the reason if refused, and (when allowed) Upload or Replace. */
export function DocumentRow({ doc, onChanged }: { doc: VendorDocument; onChanged: () => Promise<unknown> }) {
  const t = useTranslations('vendors.verification');
  const locale = useLocale();
  const titleId = useId();
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [problem, setProblem] = useState<string | null>(null);
  const [requestUpload] = useMutation<{ requestVendorDocumentUpload: VendorDocumentUploadTicket }>(REQUEST_VENDOR_DOCUMENT_UPLOAD);
  const [submitDocument] = useMutation(SUBMIT_VENDOR_DOCUMENT);

  const key = DOC_KEY[doc.type];
  const name = t(`documents.${key}.name`);
  const { icon: Icon, tone } = BADGE[doc.status];
  const busy = phase !== 'idle';
  const hasFile = doc.status !== 'NOT_SUBMITTED';
  const date = doc.uploadedAt
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(doc.uploadedAt))
    : null;

  async function upload(file: File) {
    setProblem(null);
    const bad = documentFileProblem(file);
    if (bad) {
      setProblem(t('errors.file'));
      return;
    }
    try {
      setPhase('preparing');
      const ticketRes = await requestUpload({
        variables: { input: { type: doc.type, fileName: file.name.slice(0, 200), contentType: file.type, sizeBytes: file.size } },
        context: { silentErrors: true },
      });
      const ticket = ticketRes.data?.requestVendorDocumentUpload;
      if (!ticket) {
        setProblem(serverMessage(ticketRes.error) ?? t('errors.generic'));
        return;
      }

      setPhase('uploading');
      // Send exactly the headers the server signed, nothing added, nothing dropped.
      const headers: Record<string, string> = {};
      for (const h of ticket.headers) headers[h.name] = h.value;
      const put = await fetch(ticket.uploadUrl, { method: 'PUT', headers, body: file });
      if (!put.ok) {
        setProblem(t('errors.upload'));
        return;
      }

      setPhase('saving');
      const done = await submitDocument({ variables: { type: doc.type, uploadToken: ticket.uploadToken }, context: { silentErrors: true } });
      if (!done.data) {
        setProblem(serverMessage(done.error) ?? t('errors.generic'));
        return;
      }
      toast.success(t('uploaded', { name }));
      await onChanged();
    } catch (e) {
      setProblem(serverMessage(e) ?? t('errors.upload'));
    } finally {
      setPhase('idle');
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <li data-testid={`doc-${doc.type}`} aria-labelledby={titleId} className="rounded-xl border border-border-subtle bg-surface-default p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={titleId} className="break-words text-base font-semibold text-text-primary">{name}</h3>
            <span className="rounded-full border border-border-subtle px-2 py-0.5 text-xs font-medium text-text-secondary">
              {doc.required ? t('required') : t('optional')}
            </span>
            <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', tone)}>
              <Icon className="size-3.5" aria-hidden />
              {t(`status.${DOC_STATUS_KEY[doc.status]}`)}
            </span>
          </div>
          <p id={hintId} className="text-sm text-text-secondary">{t(`documents.${key}.hint`)}</p>
          {hasFile && (doc.fileName || date) && (
            <p className="flex min-w-0 items-start gap-1.5 text-sm text-text-primary">
              <FileText className="mt-0.5 size-4 shrink-0 text-text-secondary" aria-hidden />
              <span className="min-w-0 break-all">
                {doc.fileName}
                {date ? <span className="text-text-secondary">{doc.fileName ? ' · ' : ''}{t('sentOn', { date })}</span> : null}
              </span>
            </p>
          )}
          {doc.status === 'REJECTED' && doc.rejectionReason && (
            <div className="rounded-lg bg-surface-danger p-3 text-sm text-text-danger">
              <p className="font-semibold">{t('rejectionReason')}</p>
              <p className="mt-0.5 break-words whitespace-pre-wrap">{doc.rejectionReason}</p>
            </div>
          )}
        </div>

        {canUpload(doc.status) && (
          <div className="shrink-0">
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              data-testid={`file-${doc.type}`}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
              }}
            />
            <button
              type="button"
              disabled={busy}
              aria-describedby={hintId}
              onClick={() => inputRef.current?.click()}
              className={doc.status === 'REJECTED' ? VENDOR_BTN_PRIMARY : VENDOR_BTN_SECONDARY}
            >
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <UploadCloud aria-hidden />}
              {doc.status === 'REJECTED' ? t('replaceNamed', { name }) : t('uploadNamed', { name })}
            </button>
          </div>
        )}
      </div>

      <div role="status" aria-live="polite" className="mt-2 text-sm text-text-secondary">
        {phase !== 'idle' ? t(`progress.${phase}`) : null}
      </div>
      {problem && (
        <p role="alert" className="mt-2 break-words rounded-lg bg-surface-danger p-3 text-sm text-text-danger">{problem}</p>
      )}
    </li>
  );
}
