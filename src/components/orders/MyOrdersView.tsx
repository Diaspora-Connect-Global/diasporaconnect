'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { ChevronDown, Package, ShoppingBag } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from '@/i18n/navigation';
import { ConfirmationModal } from '@/components/custom/confirmationModal';
import { EmptyState, ErrorState } from '@/components/feedback';
import { ICON_CHIP_CLASS } from '@/components/more/MoreLinkCard';
import { OrderStatusPill } from '@/components/vendors/orders/OrderStatusPill';
import { formatMinorExact } from '@/lib/compensation';
import { toCdnUrl } from '@/lib/cdn';
import { CANCEL_MARKETPLACE_ORDER, COMPLETE_MARKETPLACE_ORDER, CONFIRM_ORDER_DELIVERY } from '@/services/gql/marketplace';
import { MY_ORDERS_COMMERCE } from '@/services/gql/commerce';
import type {
  CancelMarketplaceOrderResponse,
  CompleteMarketplaceOrderResponse,
  ConfirmOrderDeliveryResponse,
} from '@/services/gql/types/marketplace';
import type { CommerceMyOrdersData, CommerceOrder } from '@/services/gql/types/commerce';
import { OrderPaymentPanel } from '@/components/commerce/OrderPaymentPanel';
import { ReportPaymentDialog } from '@/components/commerce/ReportPaymentDialog';
import { FulfilmentChip, PaymentStatusChip, PAYMENT_STATUS_KEYS } from '@/components/commerce/StatusChips';
import { useCommerceErrorText } from '@/components/commerce/errors';
import { longDate, money } from '@/components/commerce/format';
import { ORDER_ITEM_PRODUCT, ORDER_SELLER, type OrderItemProductData, type OrderSellerData } from '@/services/gql/myOrders';

const PAGE_SIZE = 10;
/** Server-side status filters (myOrders takes one status). `all` sends none. */
const FILTERS = { all: undefined, toConfirm: 'DELIVERED', completed: 'COMPLETED', cancelled: 'CANCELLED' } as const;
type FilterKey = keyof typeof FILTERS;
const FILTER_KEYS = Object.keys(FILTERS) as FilterKey[];

/** Statuses with their own one-line explanation (anything else shows none). */
const HINTED = new Set(['CREATED', 'PAID', 'IN_PROGRESS', 'SHIPPED', 'DELIVERED', 'DISPUTED', 'COMPLETED', 'CANCELLED', 'REFUNDED']);
/** The buyer confirms receipt here: SHIPPED is marked delivered first, then completed. */
const CAN_CONFIRM = new Set(['SHIPPED', 'DELIVERED']);
/** Only an unpaid order can be cancelled by the buyer from this list. */
const CAN_CANCEL = new Set(['CREATED']);
/** Orders paid outside DiaspoPlug can be cancelled until the seller ships them. */
const CAN_CANCEL_OFF_PLATFORM = new Set(['CREATED', 'IN_PROGRESS']);
const isOffPlatform = (o: CommerceOrder) => Boolean(o.payment_method) && o.payment_method !== 'PLATFORM';
const PAYMENT_FILTERS = ['all', ...PAYMENT_STATUS_KEYS] as const;
type PaymentFilterKey = (typeof PAYMENT_FILTERS)[number];

const SILENT = { context: { silentErrors: true } } as const;
const NO_PAGES: CommerceOrder[][] = [];
/** A refused mutation RESOLVES under errorPolicy 'all'; this tells it apart from a success. */
const failed = (res: { error?: unknown } | null | undefined, ok: boolean | null | undefined) => Boolean(res?.error) || !ok;

const BTN_PRIMARY =
  'inline-flex min-h-10 items-center justify-center rounded-full bg-surface-brand px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand focus-visible:ring-offset-2';
const BTN_SECONDARY =
  'inline-flex min-h-10 items-center justify-center rounded-full border border-border-subtle bg-surface-default px-4 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-subtle disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand';

type ItemInfo = { title: string | null; image: string | null };

/**
 * Titles/pictures of each order's first item and each seller's shop name, looked up
 * once per id (bounded by the page: at most one product and one seller per order).
 * Look-ups that fail keep the fallback text.
 */
function useOrderLabels(orders: CommerceOrder[]) {
  const client = useApolloClient();
  const [items, setItems] = useState<Record<string, ItemInfo>>({});
  const [sellers, setSellers] = useState<Record<string, string>>({});
  const asked = useRef<Set<string>>(new Set());

  useEffect(() => {
    const productIds = [...new Set(orders.map((o) => o.items?.[0]?.product_id).filter((id): id is string => Boolean(id)))].filter(
      (id) => !asked.current.has(`p:${id}`),
    );
    const vendorIds = [...new Set(orders.map((o) => o.vendor_id).filter((id): id is string => Boolean(id)))].filter(
      (id) => !asked.current.has(`v:${id}`),
    );
    if (productIds.length === 0 && vendorIds.length === 0) return;
    productIds.forEach((id) => asked.current.add(`p:${id}`));
    vendorIds.forEach((id) => asked.current.add(`v:${id}`));

    void Promise.all(
      productIds.map((id) =>
        client
          .query<OrderItemProductData>({ query: ORDER_ITEM_PRODUCT, variables: { product_id: id }, fetchPolicy: 'cache-first', ...SILENT })
          .then((res) => {
            const p = res.data?.getProduct?.product;
            return [id, { title: p?.title?.trim() || null, image: p?.images?.[0] || null }] as const;
          })
          .catch(() => [id, { title: null, image: null }] as const),
      ),
    ).then((pairs) => setItems((prev) => ({ ...prev, ...Object.fromEntries(pairs) })));

    void Promise.all(
      vendorIds.map((id) =>
        client
          .query<OrderSellerData>({ query: ORDER_SELLER, variables: { vendorId: id }, fetchPolicy: 'cache-first', ...SILENT })
          .then((res) => [id, res.data?.getVendor?.displayName?.trim() || ''] as const)
          .catch(() => [id, ''] as const),
      ),
    ).then((pairs) => setSellers((prev) => ({ ...prev, ...Object.fromEntries(pairs.filter(([, name]) => name)) })));
  }, [orders, client]);

  return { items, sellers };
}

/** The terms the buyer agreed to, repeated before a cancellation is confirmed. */
function CancelTerms({ order }: { order: CommerceOrder }) {
  const tc = useTranslations('commerceBuyer.card');
  const terms = order.payment_terms;
  const paid = (order.amount_paid_minor ?? 0) > 0;
  const locale = useLocale();
  if (!isOffPlatform(order) && order.order_kind !== 'PRE_ORDER') return null;
  return (
    <div className="space-y-1.5 rounded-xl bg-surface-subtle p-3 text-sm text-text-primary" data-testid="cancel-terms">
      <p className="font-semibold">{tc('termsTitle')}</p>
      {terms?.deposit_refundable != null && <p>{terms.deposit_refundable ? tc('depositRefundable') : tc('depositNonRefundable')}</p>}
      {terms?.cancellation_terms && <p className="whitespace-pre-wrap break-words text-text-secondary">{terms.cancellation_terms}</p>}
      {paid && <p>{tc('paidNote', { amount: money(order.amount_paid_minor, order.currency, locale) })}</p>}
      <p className="text-text-secondary">{tc('refundBetweenYou')}</p>
    </div>
  );
}

function OrderCard({
  order,
  item,
  seller,
  busy,
  onConfirm,
  onCancel,
  onReport,
}: {
  order: CommerceOrder;
  item: ItemInfo | undefined;
  seller: string | undefined;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onReport: () => void;
}) {
  const t = useTranslations('myOrders');
  const tc = useTranslations('commerceBuyer.card');
  const [expanded, setExpanded] = useState(false);
  const off = isOffPlatform(order);
  const outstanding = order.outstanding_minor ?? 0;
  const canReport = off && outstanding > 0 && !['CANCELLED', 'REFUNDED', 'COMPLETED'].includes(String(order.status).toUpperCase());
  const hasPayment = Boolean(order.payment_status);
  const format = useFormatter();
  const locale = useLocale();
  const status = String(order.status ?? '').toUpperCase();
  const canConfirm = off ? status === 'SHIPPED' : CAN_CONFIRM.has(status);
  const itemCount = order.items?.length ?? 0;
  const extra = Math.max(0, itemCount - 1);
  const quantity = order.items?.[0]?.quantity ?? 0;
  const image = item?.image ? toCdnUrl(item.image) : null;
  const placed = order.created_at ? new Date(order.created_at) : null;

  return (
    <li className="rounded-2xl border border-border-subtle bg-surface-default p-4" data-testid="my-order" data-status={status}>
      <div className="flex items-start gap-3">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="size-14 shrink-0 rounded-xl object-cover" loading="lazy" />
        ) : (
          <span className={`grid size-14 shrink-0 place-items-center rounded-xl ${ICON_CHIP_CLASS}`}>
            <Package className="size-6" strokeWidth={1.75} aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <h2 className="min-w-0 flex-1 text-base font-semibold leading-snug text-text-primary [overflow-wrap:anywhere]">
              {item?.title || t('item.fallback')}
              {quantity > 1 && <span className="ml-1 font-normal text-muted-foreground">{t('item.quantity', { count: quantity })}</span>}
            </h2>
            {order.fulfillment_status ? <FulfilmentChip status={order.fulfillment_status} /> : <OrderStatusPill status={status} />}
          </div>
          {(hasPayment || order.order_kind === 'PRE_ORDER') && (
            <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <PaymentStatusChip status={order.payment_status} />
              {order.order_kind === 'PRE_ORDER' && (
                <span className="inline-flex rounded-full bg-surface-brand-subtle px-2.5 py-1 text-xs font-medium text-text-brand">{tc('preorder')}</span>
              )}
              {order.order_number && <span className="text-xs text-muted-foreground">{tc('orderNumber', { number: order.order_number })}</span>}
            </p>
          )}
          {extra > 0 && <p className="mt-0.5 text-sm text-muted-foreground">{t('item.more', { count: extra })}</p>}
          {seller && <p className="mt-0.5 text-sm text-text-primary [overflow-wrap:anywhere]">{t('item.seller', { name: seller })}</p>}
          <p className="mt-1 flex flex-wrap gap-x-2 text-sm text-muted-foreground">
            {placed && !Number.isNaN(placed.getTime()) && (
              <span>{t('item.placed', { date: format.dateTime(placed, { day: 'numeric', month: 'short', year: 'numeric' }) })}</span>
            )}
            <span>
              {t('total')}:{' '}
              <span className="font-semibold text-text-primary">{formatMinorExact(Math.max(0, order.total_amount ?? 0), order.currency, locale)}</span>
            </span>
          </p>
          {order.amount_paid_minor != null && (
            <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted-foreground" data-testid="my-order-amounts">
              <span>{tc('paid')}: <span className="font-semibold text-text-primary">{money(order.amount_paid_minor, order.currency, locale)}</span></span>
              {outstanding > 0 && <span>{tc('outstanding')}: <span className="font-semibold text-text-primary">{money(outstanding, order.currency, locale)}</span></span>}
            </p>
          )}
          {order.order_kind === 'PRE_ORDER' && outstanding > 0 && (order.deposit_due_minor ?? 0) > 0 && (order.amount_paid_minor ?? 0) === 0 && (
            <p className="mt-0.5 text-sm text-text-primary">{tc('depositDue', { amount: money(order.deposit_due_minor, order.currency, locale) })}</p>
          )}
          {order.order_kind === 'PRE_ORDER' && order.balance_due_at && outstanding > 0 && (
            <p className="mt-0.5 text-sm text-text-primary">{tc('balanceDue', { date: longDate(order.balance_due_at, locale) ?? '' })}</p>
          )}
        </div>
      </div>

      {!off && HINTED.has(status) && <p className="mt-3 text-sm leading-relaxed text-text-secondary">{t(`hint.${status}`)}</p>}

      {off && <p className="mt-3 text-sm leading-relaxed text-text-secondary">{tc(`hint.${order.payment_status && ['PENDING', 'PAID', 'PARTIALLY_PAID'].includes(order.payment_status) ? order.payment_status : 'UNPAID'}`)}</p>}

      {(canConfirm || (off ? CAN_CANCEL_OFF_PLATFORM : CAN_CANCEL).has(status) || canReport || hasPayment) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {canReport && (
            <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={onReport} data-testid="my-order-report">
              {tc('ivePaid')}
            </button>
          )}
          {canConfirm && (
            <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={onConfirm} data-testid="my-order-confirm">
              {t('actions.received')}
            </button>
          )}
          {(off ? CAN_CANCEL_OFF_PLATFORM : CAN_CANCEL).has(status) && (
            <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={onCancel} data-testid="my-order-cancel">
              {t('actions.cancel')}
            </button>
          )}
          {hasPayment && (
            <button
              type="button"
              className={`${BTN_SECONDARY} gap-1`}
              aria-expanded={expanded}
              onClick={() => setExpanded((v) => !v)}
              data-testid="my-order-details"
            >
              {expanded ? tc('hideDetails') : tc('details')}
              <ChevronDown className={`size-4 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden />
            </button>
          )}
        </div>
      )}
      {expanded && <OrderPaymentPanel order={order} />}
    </li>
  );
}

/**
 * `/orders` — what the viewer bought on the marketplace, newest first. The buyer
 * confirms receipt here, which completes the order and releases the escrowed
 * payment to the seller (buyer-only on the server), and can cancel an order that
 * was never paid. Filters are server-side; "Show more" pages by 10.
 */
export function MyOrdersView() {
  const t = useTranslations('myOrders');
  const client = useApolloClient();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [payFilter, setPayFilter] = useState<PaymentFilterKey>('all');
  const status = FILTERS[filter];
  const paymentStatus = payFilter === 'all' ? undefined : payFilter;
  const tc = useTranslations('commerceBuyer.card');
  const tf = useTranslations('commerceBuyer.paymentStatus');
  const errorText = useCommerceErrorText();
  const [reporting, setReporting] = useState<CommerceOrder | null>(null);

  const { data, loading, error, refetch } = useQuery<CommerceMyOrdersData>(MY_ORDERS_COMMERCE, {
    variables: { status, payment_status: paymentStatus, page: 1, limit: PAGE_SIZE },
    fetchPolicy: 'cache-and-network',
    ...SILENT,
  });

  // Later pages, appended below page 1; reset whenever the filter changes.
  const laterKey = `${filter}|${payFilter}`;
  const [later, setLater] = useState<{ key: string; pages: CommerceOrder[][] }>({ key: laterKey, pages: [] });
  const laterPages = later.key === laterKey ? later.pages : NO_PAGES;
  const [loadingMore, setLoadingMore] = useState(false);
  // Status changes made here, applied over every list until the next fetch replaces them.
  const [statusOverride, setStatusOverride] = useState<Record<string, string>>({});

  const total = data?.myOrders?.total ?? 0;
  const orders = useMemo(() => {
    const seen = new Set<string>();
    return [data?.myOrders?.orders ?? [], ...laterPages]
      .flat()
      .filter((o) => (o?.id && !seen.has(o.id) ? (seen.add(o.id), true) : false))
      .map((o) => (statusOverride[o.id] ? { ...o, status: statusOverride[o.id] as CommerceOrder['status'] } : o));
  }, [data, laterPages, statusOverride]);
  const { items, sellers } = useOrderLabels(orders);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const res = await client.query<CommerceMyOrdersData>({
        query: MY_ORDERS_COMMERCE,
        variables: { status, payment_status: paymentStatus, page: laterPages.length + 2, limit: PAGE_SIZE },
        fetchPolicy: 'network-only',
        ...SILENT,
      });
      const next = res.data?.myOrders?.orders ?? [];
      setLater({ key: laterKey, pages: [...laterPages, next] });
    } catch {
      toast.error(t('error'));
    } finally {
      setLoadingMore(false);
    }
  };

  const [confirmDelivery] = useMutation<ConfirmOrderDeliveryResponse>(CONFIRM_ORDER_DELIVERY, SILENT);
  const [completeOrder] = useMutation<CompleteMarketplaceOrderResponse>(COMPLETE_MARKETPLACE_ORDER, SILENT);
  const [cancelOrder] = useMutation<CancelMarketplaceOrderResponse>(CANCEL_MARKETPLACE_ORDER, SILENT);
  const [pending, setPending] = useState<{ kind: 'confirm' | 'cancel'; order: CommerceOrder } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refreshCounts = () => {
    void refetch();
    // The More page's "My orders" row reads these; refetch them if they are mounted.
    void client.refetchQueries({ include: ['MoreOrdersToConfirm'] });
  };

  const runConfirm = async (order: CommerceOrder) => {
    setBusyId(order.id);
    try {
      if (String(order.status).toUpperCase() === 'SHIPPED') {
        const delivered = await confirmDelivery({ variables: { order_id: order.id } });
        if (failed(delivered, delivered.data?.confirmOrderDelivery?.success)) {
          toast.error(delivered.error ? errorText(delivered.error, 'order') : t('toast.confirmFailed'));
          return;
        }
        setStatusOverride((prev) => ({ ...prev, [order.id]: 'DELIVERED' }));
      }
      if (isOffPlatform(order)) {
        // Off-platform orders complete by themselves once delivered AND fully paid: only delivery is confirmed here.
        toast.success(t('toast.confirmed'));
        refreshCounts();
        return;
      }
      const done = await completeOrder({ variables: { order_id: order.id } });
      if (failed(done, done.data?.completeMarketplaceOrder?.success)) {
        toast.error(t('toast.confirmFailed'));
        return;
      }
      setStatusOverride((prev) => ({ ...prev, [order.id]: done.data?.completeMarketplaceOrder?.order?.status ?? 'COMPLETED' }));
      toast.success(t('toast.confirmed'));
      refreshCounts();
    } catch {
      toast.error(t('toast.confirmFailed'));
    } finally {
      setBusyId(null);
    }
  };

  const runCancel = async (order: CommerceOrder) => {
    setBusyId(order.id);
    try {
      const res = await cancelOrder({ variables: { order_id: order.id } });
      if (failed(res, res.data?.cancelMarketplaceOrder?.success)) {
        toast.error(res.error ? errorText(res.error, 'cancel') : t('toast.cancelFailed'));
        return;
      }
      setStatusOverride((prev) => ({ ...prev, [order.id]: res.data?.cancelMarketplaceOrder?.order?.status ?? 'CANCELLED' }));
      toast.success(t('toast.cancelled'));
      refreshCounts();
    } catch {
      toast.error(t('toast.cancelFailed'));
    } finally {
      setBusyId(null);
    }
  };

  const onDialogConfirm = () => {
    if (!pending) return;
    const { kind, order } = pending;
    setPending(null);
    void (kind === 'confirm' ? runConfirm(order) : runCancel(order));
  };

  const firstLoad = loading && !data;
  const hasMore = orders.length < total && (laterPages.length === 0 || laterPages[laterPages.length - 1].length === PAGE_SIZE);

  return (
    <div className="h-app-inner overflow-y-auto scrollbar-hide bg-background" data-testid="my-orders-page">
      <div className="mx-auto w-full max-w-3xl px-4 py-4 pb-10 lg:py-6">
        <header>
          <h1 className="text-2xl font-bold text-text-primary sm:text-3xl">{t('title')}</h1>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground sm:text-base">{t('subtitle')}</p>
        </header>

        <div role="group" aria-label={t('filtersLabel')} className="mt-4 flex flex-wrap gap-2">
          {FILTER_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              data-testid={`my-orders-filter-${key}`}
              className={`min-h-9 rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand ${
                filter === key ? 'border-transparent bg-surface-brand text-white' : 'border-border-subtle bg-surface-default text-text-primary hover:bg-surface-subtle'
              }`}
            >
              {t(`filters.${key}`)}
            </button>
          ))}
        </div>

        <div role="group" aria-label={tc('paymentFiltersLabel')} className="mt-2 flex flex-wrap gap-2">
          {PAYMENT_FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={payFilter === key}
              onClick={() => setPayFilter(key)}
              data-testid={`my-orders-payfilter-${key}`}
              className={`min-h-9 rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand ${
                payFilter === key ? 'border-transparent bg-surface-brand text-white' : 'border-border-subtle bg-surface-default text-text-primary hover:bg-surface-subtle'
              }`}
            >
              {key === 'all' ? tc('allPayments') : tf(key)}
            </button>
          ))}
        </div>

        <div className="mt-4" aria-busy={firstLoad}>
          {firstLoad ? (
            <ul className="space-y-3" aria-hidden>
              {[0, 1, 2].map((i) => (
                <li key={i} className="h-32 animate-pulse rounded-2xl border border-border-subtle bg-surface-subtle" />
              ))}
            </ul>
          ) : error && orders.length === 0 ? (
            <ErrorState size="md" title={t('error')} description="" retryLabel={t('retry')} onRetry={() => void refetch()} />
          ) : orders.length === 0 ? (
            filter === 'all' && payFilter === 'all' ? (
              <EmptyState
                size="md"
                icon={ShoppingBag}
                title={t('empty.title')}
                description={t('empty.body')}
                action={
                  <Link href="/marketplace" prefetch={false} className={BTN_PRIMARY}>
                    {t('empty.action')}
                  </Link>
                }
              />
            ) : (
              <EmptyState size="sm" icon={Package} title={t('emptyFilter')} />
            )
          ) : (
            <>
              <ul className="space-y-3" data-testid="my-orders-list">
                {orders.map((order) => (
                  <OrderCard
                    key={order.id}
                    order={order}
                    item={order.items?.[0]?.product_id ? items[order.items[0].product_id] : undefined}
                    seller={order.vendor_id ? sellers[order.vendor_id] : undefined}
                    busy={busyId === order.id}
                    onConfirm={() => setPending({ kind: 'confirm', order })}
                    onCancel={() => setPending({ kind: 'cancel', order })}
                    onReport={() => setReporting(order)}
                  />
                ))}
              </ul>
              {hasMore && (
                <div className="mt-4 flex justify-center">
                  <button type="button" className={BTN_SECONDARY} onClick={() => void loadMore()} disabled={loadingMore} data-testid="my-orders-more">
                    {t('loadMore')}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <p className="mt-6 text-sm text-muted-foreground">
          {t('help')}{' '}
          <Link href="/contact" prefetch={false} className="font-medium text-text-brand underline-offset-2 hover:underline">
            {t('helpLink')}
          </Link>
        </p>
      </div>

      <ConfirmationModal
        open={pending?.kind === 'confirm'}
        onCancel={() => setPending(null)}
        onConfirm={onDialogConfirm}
        title={t('confirm.title')}
        description={t('confirm.body')}
        confirmText={t('confirm.action')}
        cancelText={t('confirm.cancel')}
      />
      <ConfirmationModal
        open={pending?.kind === 'cancel'}
        onCancel={() => setPending(null)}
        onConfirm={onDialogConfirm}
        title={t('cancelOrder.title')}
        description={pending?.kind === 'cancel' && isOffPlatform(pending.order) ? tc('cancelBody') : t('cancelOrder.body')}
        confirmText={t('cancelOrder.action')}
        cancelText={t('cancelOrder.keep')}
        confirmVariant="destructive"
      >
        {pending?.kind === 'cancel' && <CancelTerms order={pending.order} />}
      </ConfirmationModal>
      {reporting && (
        <ReportPaymentDialog
          order={reporting}
          open
          onOpenChange={(o) => !o && setReporting(null)}
          onReported={() => void refetch()}
        />
      )}
    </div>
  );
}
