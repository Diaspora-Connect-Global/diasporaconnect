'use client';

import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';

import { Link } from '@/i18n/navigation';
import { VENDOR_CARD, VENDOR_LINK, VENDOR_TD, VENDOR_TH } from '@/components/vendors/shell';

export interface OrderListRow {
  id: string;
  /** Already formatted for the viewer's locale. */
  date: string;
  customer: string;
  /** Already formatted money. */
  amount: string;
  badge: ReactNode;
  /** Payment method, payment status and the "awaiting your confirmation" marker. */
  payment?: ReactNode;
  /** An extra action (e.g. confirm delivery), shown beside the link to the order. */
  action?: ReactNode;
}

export interface OrderListLabels {
  customer: string;
  date: string;
  amount: string;
  status: string;
  actions: string;
  viewOrder: string;
  /** Header of the payment column; the column shows only when a row has `payment`. */
  payment?: string;
}

/**
 * Orders as stacked cards on a phone and a table from `md`. Rows link to the order
 * by id in the URL only; no raw id is ever shown.
 */
export function OrderList({ rows, labels }: { rows: OrderListRow[]; labels: OrderListLabels }) {
  const showPayment = rows.some((r) => r.payment != null);
  return (
    <>
      <ul className="space-y-3 md:hidden">
        {rows.map((row) => (
          <li key={row.id} className={`${VENDOR_CARD} p-4`}>
            <Link
              href={`/vendors/orders/${row.id}`}
              prefetch={false}
              aria-label={`${labels.viewOrder}: ${row.customer}`}
              className="flex items-start gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-semibold text-text-primary">{row.customer}</p>
                <p className="mt-0.5 text-sm text-text-secondary">{row.date}</p>
                <p className="mt-2 text-base font-semibold text-text-primary">{row.amount}</p>
                {row.payment ? <div className="mt-2 flex flex-wrap gap-1.5">{row.payment}</div> : null}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {row.badge}
                <ChevronRight className="size-4 text-text-tertiary" aria-hidden="true" />
              </div>
            </Link>
            {row.action ? <div className="mt-3 border-t border-border-subtle pt-3">{row.action}</div> : null}
          </li>
        ))}
      </ul>

      <div className={`${VENDOR_CARD} hidden overflow-hidden md:block`}>
        <table className="w-full">
          <thead className="bg-surface-subtle">
            <tr>
              <th scope="col" className={VENDOR_TH}>{labels.customer}</th>
              <th scope="col" className={VENDOR_TH}>{labels.date}</th>
              <th scope="col" className={VENDOR_TH}>{labels.amount}</th>
              <th scope="col" className={VENDOR_TH}>{labels.status}</th>
              {showPayment ? <th scope="col" className={VENDOR_TH}>{labels.payment}</th> : null}
              <th scope="col" className={VENDOR_TH}>{labels.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {rows.map((row) => (
              <tr key={row.id} className="transition-colors hover:bg-surface-subtle">
                <td className={`${VENDOR_TD} max-w-[14rem] break-words font-medium`}>{row.customer}</td>
                <td className={`${VENDOR_TD} whitespace-nowrap text-text-secondary`}>{row.date}</td>
                <td className={`${VENDOR_TD} whitespace-nowrap font-medium`}>{row.amount}</td>
                <td className={VENDOR_TD}>{row.badge}</td>
                {showPayment ? (
                  <td className={VENDOR_TD}>
                    <div className="flex flex-wrap gap-1.5">{row.payment}</div>
                  </td>
                ) : null}
                <td className={VENDOR_TD}>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <Link href={`/vendors/orders/${row.id}`} prefetch={false} className={VENDOR_LINK}>
                      {labels.viewOrder}
                    </Link>
                    {row.action}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
