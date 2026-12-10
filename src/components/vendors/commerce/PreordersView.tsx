'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useLocale, useTranslations } from 'next-intl';
import { CalendarClock } from 'lucide-react';
import { toast } from 'sonner';

import PageLoader from '@/components/custom/PageLoader';
import { EmptyState, ErrorState } from '@/components/feedback';
import { Link } from '@/i18n/navigation';
import { StatusPill } from '@/components/vendors/orders/OrderStatusPill';
import { VENDOR_BTN_PRIMARY, VENDOR_BTN_SECONDARY, VENDOR_CARD, VENDOR_CARD_PAD, VendorScreenHeading } from '@/components/vendors/shell';
import { formatMinorExact } from '@/lib/compensation';
import { MY_PREORDER_DASHBOARD, SET_PRODUCT_SALE_STAGE } from '@/services/gql/commerceVendor';
import type { MyPreorderDashboardResponse, PreorderProductSummary, PreorderTier, SetProductSaleStageResponse } from '@/services/gql/types/commerceVendor';

import { ConfirmDialog } from './ConfirmDialog';
import { refusalFromThrown, refusalOf } from './outcome';
import { useCommerceError } from './useCommerceError';

type StageAction = { kind: 'open' | 'pause' | 'launch'; item: PreorderProductSummary };

const STAGE_TONE = { ANNOUNCED: 'info', PRE_ORDER: 'warning', LAUNCHED: 'success' } as const;
const NOTIFICATION_KINDS = ['PREORDER_OPENED', 'LAUNCHED', 'TERMS_CHANGED'];

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl bg-surface-subtle p-3">
      <dt className="text-xs text-text-secondary">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold text-text-primary">{value}</dd>
    </div>
  );
}

/** The pre-orders section: one card per pre-order product, from ONE dashboard query. */
export function PreordersView() {
  const t = useTranslations('vendors.preorders');
  const locale = useLocale();
  const commerceError = useCommerceError();
  const { data, loading, error, refetch } = useQuery<MyPreorderDashboardResponse>(MY_PREORDER_DASHBOARD, { fetchPolicy: 'cache-and-network' });
  const [setStage] = useMutation<SetProductSaleStageResponse>(SET_PRODUCT_SALE_STAGE);
  const [action, setAction] = useState<StageAction | null>(null);
  const [busy, setBusy] = useState(false);

  const items = data?.myPreorderDashboard ?? [];

  const run = async (kind: StageAction['kind'], item: PreorderProductSummary) => {
    if (busy) return;
    setBusy(true);
    try {
      const stage = kind === 'open' ? 'PRE_ORDER' : kind === 'pause' ? 'ANNOUNCED' : 'LAUNCHED';
      const result = await setStage({ variables: { product_id: item.preorder.product_id, stage } });
      const refusal = refusalOf(result, (d) => d.setProductSaleStage);
      if (refusal) {
        toast.error(commerceError(refusal, t('actionFailed')));
        return;
      }
      toast.success(t(`done.${kind}`));
      setAction(null);
      await refetch();
    } catch (err) {
      toast.error(commerceError(refusalFromThrown(err), t('actionFailed')));
    } finally {
      setBusy(false);
    }
  };

  const heading = <VendorScreenHeading title={t('title')} subtitle={t('subtitle')} />;

  if (loading && !data) return <PageLoader />;

  if (error && !data) {
    return (
      <div className="space-y-6">
        {heading}
        <div className={VENDOR_CARD}>
          <ErrorState size="sm" title={t('loadFailedTitle')} description={t('loadFailedDescription')} retryLabel={t('retry')} onRetry={() => void refetch()} />
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="space-y-6">
        {heading}
        <div className={VENDOR_CARD}>
          <EmptyState
            icon={CalendarClock}
            size="sm"
            title={t('emptyTitle')}
            description={t('emptyDescription')}
            action={
              <Link href="/vendors/products/add-product" prefetch={false} className={VENDOR_BTN_PRIMARY}>
                {t('addProduct')}
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const tierUsage = (tier: PreorderTier) =>
    !tier.enabled ? t('tierOff') : tier.quantity_limit != null ? t('tierLimited', { taken: tier.units_taken, limit: tier.quantity_limit }) : t('tierUnlimited', { taken: tier.units_taken });

  const dateText = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' }) : null);

  return (
    <div className="space-y-6">
      {heading}
      <ul className="space-y-4">
        {items.map((item) => {
          const p = item.preorder;
          const stage = p.stage in STAGE_TONE ? (p.stage as keyof typeof STAGE_TONE) : null;
          const expected = dateText(p.expected_release_at);
          return (
            <li key={p.product_id} className={`${VENDOR_CARD} ${VENDOR_CARD_PAD} space-y-4`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="break-words text-lg font-semibold text-text-primary">{item.product_title}</h2>
                  <p className="mt-1 text-sm text-text-secondary">{expected ? t('expectedOn', { date: expected }) : t('noExpectedDate')}</p>
                </div>
                {stage ? <StatusPill tone={STAGE_TONE[stage]}>{t(`stage.${stage}`)}</StatusPill> : null}
              </div>

              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                <Stat label={t('stats.waitlist')} value={item.waitlist_count} />
                <Stat label={t('stats.earlyAccessOrders')} value={t('stats.ordersUnits', { orders: item.early_access_orders, units: item.early_access_units })} />
                <Stat label={t('stats.depositOrders')} value={t('stats.ordersUnits', { orders: item.deposit_orders, units: item.deposit_units })} />
                <Stat label={t('stats.depositsPaid')} value={item.deposits_paid} />
                <Stat label={t('stats.outstanding')} value={formatMinorExact(item.outstanding_minor, p.currency, locale)} />
                <Stat label={t('stats.completed')} value={item.completed_purchases} />
                <Stat label={t('stats.retailOrders')} value={item.retail_orders} />
              </dl>

              <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-text-secondary">{t('limits.earlyAccess')}</dt>
                  <dd className="font-medium text-text-primary">{tierUsage(p.early_access)}</dd>
                </div>
                <div>
                  <dt className="text-text-secondary">{t('limits.deposit')}</dt>
                  <dd className="font-medium text-text-primary">{tierUsage(p.deposit)}</dd>
                </div>
              </dl>

              <div>
                <h3 className="text-sm font-medium text-text-primary">{t('notifications.title')}</h3>
                {item.notifications.length === 0 ? (
                  <p className="mt-1 text-sm text-text-secondary">{t('notifications.none')}</p>
                ) : (
                  <ul className="mt-1 space-y-1 text-sm text-text-secondary">
                    {item.notifications.slice(0, 3).map((n, i) => (
                      <li key={`${n.kind}-${n.created_at}-${i}`}>
                        {t('notifications.line', {
                          kind: NOTIFICATION_KINDS.includes(n.kind) ? t(`notifications.kind.${n.kind}`) : t('notifications.kind.OTHER'),
                          count: n.recipient_count,
                          date: dateText(n.created_at) ?? '',
                        })}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-4">
                {p.stage === 'ANNOUNCED' ? (
                  <>
                    <button type="button" className={VENDOR_BTN_PRIMARY} onClick={() => setAction({ kind: 'open', item })}>
                      {t('actions.open')}
                    </button>
                    {/* The backend allows ANNOUNCED → LAUNCHED: a waitlist-only product can go straight on sale. */}
                    <button type="button" className={VENDOR_BTN_SECONDARY} onClick={() => setAction({ kind: 'launch', item })}>
                      {t('actions.launch')}
                    </button>
                  </>
                ) : null}
                {p.stage === 'PRE_ORDER' ? (
                  <>
                    <button type="button" className={VENDOR_BTN_PRIMARY} onClick={() => setAction({ kind: 'launch', item })}>
                      {t('actions.launch')}
                    </button>
                    <button type="button" className={VENDOR_BTN_SECONDARY} onClick={() => setAction({ kind: 'pause', item })}>
                      {t('actions.pause')}
                    </button>
                  </>
                ) : null}
                <Link href={`/vendors/products/${p.product_id}/edit`} prefetch={false} className={VENDOR_BTN_SECONDARY}>
                  {t('actions.edit')}
                </Link>
              </div>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={action !== null}
        title={action ? t(`confirm.${action.kind}.title`, { product: action.item.product_title }) : ''}
        description={action ? t(`confirm.${action.kind}.description`) : ''}
        confirmLabel={action ? t(`confirm.${action.kind}.confirm`) : ''}
        cancelLabel={t('confirm.cancel')}
        busy={busy}
        onCancel={() => setAction(null)}
        onConfirm={() => action && void run(action.kind, action.item)}
      >
        {action?.kind === 'launch' ? (
          <ul className="list-disc space-y-1 pl-5 text-sm text-text-secondary">
            <li>{t('confirm.launch.balances')}</li>
            <li>{t('confirm.launch.notify')}</li>
            <li>{t('confirm.launch.retail')}</li>
            <li>{t('confirm.launch.final')}</li>
          </ul>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
