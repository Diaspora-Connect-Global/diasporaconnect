'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { Package, ShoppingBag } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from '@/i18n/navigation';
import { ConfirmationModal } from '@/components/custom/confirmationModal';
import { EmptyState, ErrorState } from '@/components/feedback';
import { ICON_CHIP_CLASS } from '@/components/more/MoreLinkCard';
import { OrderStatusPill } from '@/components/vendors/orders/OrderStatusPill';
import { formatMinorExact } from '@/lib/compensation';
import { toCdnUrl } from '@/lib/cdn';
import { CANCEL_MARKETPLACE_ORDER, COMPLETE_MARKETPLACE_ORDER, CONFIRM_ORDER_DELIVERY, MY_ORDERS } from '@/services/gql/marketplace';
import type {
  CancelMarketplaceOrderResponse,
  CompleteMarketplaceOrderResponse,
  ConfirmOrderDeliveryResponse,
  MarketplaceOrderType,
  MyOrdersResponse,
} from '@/services/gql/types/marketplace';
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

const SILENT = { context: { silentErrors: true } } as const;
const NO_PAGES: MarketplaceOrderType[][] = [];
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
function useOrderLabels(orders: MarketplaceOrderType[]) {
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

function OrderCard({
  order,
  item,
  seller,
  busy,
  onConfirm,
  onCancel,
}: {
  order: MarketplaceOrderType;
  item: ItemInfo | undefined;
  seller: string | undefined;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('myOrders');
  const format = useFormatter();
  const locale = useLocale();
  const status = String(order.status ?? '').toUpperCase();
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
            <OrderStatusPill status={status} />
          </div>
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
        </div>
      </div>

      {HINTED.has(status) && <p className="mt-3 text-sm leading-relaxed text-text-secondary">{t(`hint.${status}`)}</p>}

      {(CAN_CONFIRM.has(status) || CAN_CANCEL.has(status)) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {CAN_CONFIRM.has(status) && (
            <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={onConfirm} data-testid="my-order-confirm">
              {t('actions.received')}
            </button>
          )}
          {CAN_CANCEL.has(status) && (
            <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={onCancel} data-testid="my-order-cancel">
              {t('actions.cancel')}
            </button>
          )}
        </div>
      )}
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
  const status = FILTERS[filter];

  const { data, loading, error, refetch } = useQuery<MyOrdersResponse>(MY_ORDERS, {
    variables: { status, page: 1, limit: PAGE_SIZE },
    fetchPolicy: 'cache-and-network',
    ...SILENT,
  });

  // Later pages, appended below page 1; reset whenever the filter changes.
  const [later, setLater] = useState<{ filter: FilterKey; pages: MarketplaceOrderType[][] }>({ filter, pages: [] });
  const laterPages = later.filter === filter ? later.pages : NO_PAGES;
  const [loadingMore, setLoadingMore] = useState(false);
  // Status changes made here, applied over every list until the next fetch replaces them.
  const [statusOverride, setStatusOverride] = useState<Record<string, string>>({});

  const total = data?.myOrders?.total ?? 0;
  const orders = useMemo(() => {
    const seen = new Set<string>();
    return [data?.myOrders?.orders ?? [], ...laterPages]
      .flat()
      .filter((o) => (o?.id && !seen.has(o.id) ? (seen.add(o.id), true) : false))
      .map((o) => (statusOverride[o.id] ? { ...o, status: statusOverride[o.id] as MarketplaceOrderType['status'] } : o));
  }, [data, laterPages, statusOverride]);
  const { items, sellers } = useOrderLabels(orders);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const res = await client.query<MyOrdersResponse>({
        query: MY_ORDERS,
        variables: { status, page: laterPages.length + 2, limit: PAGE_SIZE },
        fetchPolicy: 'network-only',
        ...SILENT,
      });
      const next = res.data?.myOrders?.orders ?? [];
      setLater({ filter, pages: [...laterPages, next] });
    } catch {
      toast.error(t('error'));
    } finally {
      setLoadingMore(false);
    }
  };

  const [confirmDelivery] = useMutation<ConfirmOrderDeliveryResponse>(CONFIRM_ORDER_DELIVERY, SILENT);
  const [completeOrder] = useMutation<CompleteMarketplaceOrderResponse>(COMPLETE_MARKETPLACE_ORDER, SILENT);
  const [cancelOrder] = useMutation<CancelMarketplaceOrderResponse>(CANCEL_MARKETPLACE_ORDER, SILENT);
  const [pending, setPending] = useState<{ kind: 'confirm' | 'cancel'; order: MarketplaceOrderType } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refreshCounts = () => {
    void refetch();
    // The More page's "My orders" row reads these; refetch them if they are mounted.
    void client.refetchQueries({ include: ['MoreOrdersToConfirm'] });
  };

  const runConfirm = async (order: MarketplaceOrderType) => {
    setBusyId(order.id);
    try {
      if (String(order.status).toUpperCase() === 'SHIPPED') {
        const delivered = await confirmDelivery({ variables: { order_id: order.id } });
        if (failed(delivered, delivered.data?.confirmOrderDelivery?.success)) {
          toast.error(t('toast.confirmFailed'));
          return;
        }
        setStatusOverride((prev) => ({ ...prev, [order.id]: 'DELIVERED' }));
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

  const runCancel = async (order: MarketplaceOrderType) => {
    setBusyId(order.id);
    try {
      const res = await cancelOrder({ variables: { order_id: order.id } });
      if (failed(res, res.data?.cancelMarketplaceOrder?.success)) {
        toast.error(t('toast.cancelFailed'));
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
            filter === 'all' ? (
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
        description={t('cancelOrder.body')}
        confirmText={t('cancelOrder.action')}
        cancelText={t('cancelOrder.keep')}
        confirmVariant="destructive"
      />
    </div>
  );
}
