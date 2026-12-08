'use client';

import { ChevronLeft, ChevronRight, ReceiptText } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { EmptyState, ErrorState } from '@/components/feedback';
import { VENDOR_TD, VENDOR_TH } from '@/components/vendors/shell';
import { formatMinorExact } from '@/lib/compensation';

export interface HistoryRow {
  id: string;
  createdAt?: string | null;
  purpose?: string | null;
  grossAmount?: number | null;
  currency?: string | null;
}

interface Props {
  rows: HistoryRow[];
  page: number;
  totalPages: number;
  rowsPerPage: number;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  onPage: (page: number) => void;
  onRowsPerPage: (n: number) => void;
}

const PAGER_BTN =
  'grid size-11 place-items-center rounded-full text-text-secondary hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand disabled:cursor-not-allowed disabled:opacity-50';

export function PayoutHistory({ rows, page, totalPages, rowsPerPage, loading, failed, onRetry, onPage, onRowsPerPage }: Props) {
  const t = useTranslations('vendors.payouts');
  const tCommon = useTranslations('common');
  const locale = useLocale();

  const dateOf = (iso?: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? '—'
      : new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
  };
  // Purpose may be null or a value this build does not know: never throw MISSING_MESSAGE.
  const purposeOf = (p?: string | null) =>
    p && /^[A-Z_]+$/.test(p) && t.has(`purpose.${p}`) ? t(`purpose.${p}`) : t('purpose.other');
  const amountOf = (r: HistoryRow) =>
    typeof r.grossAmount === 'number' && Number.isSafeInteger(r.grossAmount)
      ? formatMinorExact(r.grossAmount, r.currency, locale)
      : '—';

  if (failed && rows.length === 0) {
    return <ErrorState size="sm" title={t('historyFailed')} retryLabel={t('retry')} onRetry={onRetry} />;
  }
  if (rows.length === 0) {
    return <EmptyState size="sm" icon={ReceiptText} title={t('historyEmpty')} description={t('historyEmptyHint')} />;
  }

  return (
    <div aria-busy={loading}>
      {/* Phones: stacked rows */}
      <ul className="divide-y divide-border-subtle md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="break-words text-sm font-medium text-text-primary">{purposeOf(r.purpose)}</p>
              <p className="text-sm text-text-secondary">{dateOf(r.createdAt)}</p>
            </div>
            <p className="shrink-0 text-sm font-semibold text-text-primary">{amountOf(r)}</p>
          </li>
        ))}
      </ul>

      {/* md and up: table */}
      <table className="hidden w-full md:table">
        <thead className="border-b border-border-subtle">
          <tr>
            <th scope="col" className={VENDOR_TH}>{t('date')}</th>
            <th scope="col" className={VENDOR_TH}>{t('transactionType')}</th>
            <th scope="col" className={`${VENDOR_TH} text-right`}>{t('amount')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className={`${VENDOR_TD} text-text-secondary`}>{dateOf(r.createdAt)}</td>
              <td className={VENDOR_TD}>{purposeOf(r.purpose)}</td>
              <td className={`${VENDOR_TD} text-right font-medium`}>{amountOf(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
        <div className="flex items-center gap-2">
          <label htmlFor="payout-history-rows" className="text-sm text-text-secondary">{t('rowsPerPage')}</label>
          <select
            id="payout-history-rows"
            value={rowsPerPage}
            onChange={(e) => onRowsPerPage(Number(e.target.value))}
            className="min-h-11 rounded-xl border border-border-subtle bg-surface-default px-3 text-base text-text-primary focus:border-border-brand focus:outline-none focus:ring-2 focus:ring-text-brand/30 sm:text-sm"
          >
            {[10, 25, 50, 100].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-sm text-text-secondary">{t('page', { current: page, total: totalPages })}</span>
          <button type="button" className={PAGER_BTN} onClick={() => onPage(Math.max(1, page - 1))} disabled={page <= 1} aria-label={tCommon('previousPage')}>
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <button type="button" className={PAGER_BTN} onClick={() => onPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages} aria-label={tCommon('nextPage')}>
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
