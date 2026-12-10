"use client";
import { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useApolloClient } from "@apollo/client/react";
import { ArrowLeft, MapPin, Package, ShieldCheck, StickyNote, Truck, User } from "lucide-react";
import { toast } from "sonner";
import { Link, useRouter } from "@/i18n/navigation";
import { circleUserDisplayName, useCircleUser } from "@/hooks/useCircleUsers";
import { ConfirmationModal } from "@/components/custom/confirmationModal";
import PageLoader from "@/components/custom/PageLoader";
import { EmptyState, ErrorState } from "@/components/feedback";
import { ICON_CHIP_CLASS } from "@/components/more/MoreLinkCard";
import {
  VENDOR_BTN_DANGER,
  VENDOR_BTN_PRIMARY,
  VENDOR_CARD,
  VENDOR_CARD_PAD,
  VENDOR_INPUT,
  VENDOR_LABEL,
  VENDOR_LINK,
  VENDOR_SECTION_TITLE,
  VendorScreenHeading,
} from "@/components/vendors/shell";
import { OrderStatusPill } from "@/components/vendors/orders/OrderStatusPill";
import { ExternalLink } from "@/components/vendors/commerce/ExternalLink";
import { OrderFulfilmentBar } from "@/components/vendors/commerce/OrderFulfilmentBar";
import { OrderPaymentPanel } from "@/components/vendors/commerce/OrderPaymentPanel";
import { GET_VENDOR_ORDER } from "@/services/gql/commerceVendor";
import type { GetVendorOrderResponse } from "@/services/gql/types/commerceVendor";
import { formatMinorExact } from "@/lib/compensation";
import {
  CANCEL_MARKETPLACE_ORDER,
  CONFIRM_ORDER_DELIVERY,
  GET_PRODUCT,
} from "@/services/gql/marketplace";
import type {
  CancelMarketplaceOrderResponse,
  ConfirmOrderDeliveryResponse,
  GetProductResponse,
} from "@/services/gql/types/marketplace";

const hasError = (res: unknown) => Boolean((res as { error?: unknown } | null)?.error);

export default function OrderDetailsPage() {
  const t = useTranslations("vendors.orders");
  const tIdentity = useTranslations("common.identity");
  const locale = useLocale();
  const router = useRouter();
  const params = useParams();
  const orderId = params?.id as string;

  const [declineModalOpen, setDeclineModalOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState("");
  const [productNames, setProductNames] = useState<Record<string, string>>({});
  const fetchedIds = useRef<Set<string>>(new Set());
  const client = useApolloClient();

  const { data, loading, error, refetch } = useQuery<GetVendorOrderResponse>(GET_VENDOR_ORDER, {
    variables: { order_id: orderId },
    skip: !orderId,
  });

  const order = data?.getMarketplaceOrder?.order;
  // The customer is shown by name, resolved from their profile, never by id.
  const { user: buyer } = useCircleUser(order?.buyer_id ?? null);
  // Only an order the buyer pays outside DiaspoPlug gets the payment tools; older backends send
  // no method, which keeps the screen exactly as it was.
  const offPlatform = Boolean(order?.payment_method) && order?.payment_method !== "PLATFORM";

  useEffect(() => {
    const items = order?.items ?? [];
    if (items.length === 0) return;
    const unfetched = items.filter((i) => i.product_id && !fetchedIds.current.has(i.product_id));
    if (unfetched.length === 0) return;

    for (const i of unfetched) fetchedIds.current.add(i.product_id);

    Promise.all(
      unfetched.map((i) =>
        client
          .query<GetProductResponse>({ query: GET_PRODUCT, variables: { product_id: i.product_id } })
          .then((res) => ({ id: i.product_id, title: res.data?.getProduct?.product?.title ?? null }))
          .catch(() => ({ id: i.product_id, title: null }))
      )
    ).then((results) => {
      const names: Record<string, string> = {};
      for (const r of results) {
        if (r.id && r.title) names[r.id] = r.title;
      }
      if (Object.keys(names).length > 0) {
        setProductNames((prev) => ({ ...prev, ...names }));
      }
    });
  }, [order?.items, client]);

  const [cancelOrder, { loading: cancelling }] = useMutation<CancelMarketplaceOrderResponse>(
    CANCEL_MARKETPLACE_ORDER
  );
  const [confirmDelivery, { loading: confirming }] = useMutation<ConfirmOrderDeliveryResponse>(
    CONFIRM_ORDER_DELIVERY
  );

  const handleDeclineConfirm = async () => {
    try {
      const res = await cancelOrder({
        variables: { order_id: orderId, reason: declineReason || undefined },
      });
      const result = res.data?.cancelMarketplaceOrder;
      if (!result?.success || hasError(res)) {
        toast.error(result?.message ?? t("declineFailed"));
        return;
      }
      toast.success(t("orderDeclined"));
      setDeclineModalOpen(false);
      // An off-platform order stays open: the vendor may still need to record a refund.
      if (offPlatform) await refetch();
      else router.push("/vendors/orders");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("declineFailed"));
    }
  };

  const handleProcessOrder = async () => {
    try {
      const res = await confirmDelivery({ variables: { order_id: orderId } });
      const result = res.data?.confirmOrderDelivery;
      if (!result?.success || hasError(res)) {
        toast.error(result?.message ?? t("confirmFailed"));
        return;
      }
      toast.success(t("deliveryConfirmed"));
      if (offPlatform) await refetch();
      else router.push("/vendors/orders");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("confirmFailed"));
    }
  };

  const back = (
    <Link href="/vendors/orders" prefetch={false} className={VENDOR_LINK}>
      <ArrowLeft className="size-4" aria-hidden="true" />
      {t("backToOrders")}
    </Link>
  );

  if (loading && !data) {
    return <PageLoader />;
  }

  if (error && !order) {
    return (
      <div className="space-y-6">
        {back}
        <div className={VENDOR_CARD}>
          <ErrorState
            size="sm"
            title={t("loadFailedTitle")}
            description={t("loadFailedDescription")}
            retryLabel={t("retry")}
            onRetry={() => void refetch()}
          />
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="space-y-6">
        {back}
        <div className={VENDOR_CARD}>
          <EmptyState icon={Package} size="sm" title={t("orderNotFound")} description={t("orderNotFoundDescription")} />
        </div>
      </div>
    );
  }

  const currency = order.currency ?? "GHS";
  const canDecline = !["COMPLETED", "CANCELLED", "REFUNDED"].includes(order.status ?? "");
  const canConfirmDelivery = order.status === "IN_PROGRESS";
  const dateText = order.created_at
    ? new Date(order.created_at).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" })
    : "—";
  const customerName = circleUserDisplayName(buyer, tIdentity("unknownUser"));

  return (
    <div className="space-y-6">
      <VendorScreenHeading
        back={back}
        title={t("orderDetails")}
        subtitle={`${order.order_number ? `${order.order_number} · ` : ""}${customerName} · ${dateText}`}
        actions={
          offPlatform ? (
            <OrderFulfilmentBar
              order={order}
              onChanged={() => refetch()}
              onDeliver={() => void handleProcessOrder()}
              onCancel={() => setDeclineModalOpen(true)}
              delivering={confirming}
              cancelling={cancelling}
            />
          ) : (
          <>
            {canDecline && (
              <button
                type="button"
                onClick={() => setDeclineModalOpen(true)}
                disabled={cancelling}
                className={VENDOR_BTN_DANGER}
              >
                {t("declineOrder")}
              </button>
            )}
            {canConfirmDelivery && (
              <button
                type="button"
                onClick={() => void handleProcessOrder()}
                disabled={confirming}
                className={VENDOR_BTN_PRIMARY}
              >
                {confirming ? t("confirming") : t("confirmDelivery")}
              </button>
            )}
          </>
          )
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
        <div className="min-w-0 space-y-4 lg:col-span-2 lg:space-y-6">
          <section className={`${VENDOR_CARD} ${VENDOR_CARD_PAD}`}>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="mb-1 text-sm text-text-secondary">{t("orderDate")}</dt>
                <dd className="text-base font-medium text-text-primary">{dateText}</dd>
              </div>
              <div>
                <dt className="mb-1 text-sm text-text-secondary">{t("status")}</dt>
                <dd>
                  <OrderStatusPill status={order.status ?? ""} offPlatform={offPlatform} />
                </dd>
              </div>
            </dl>

            {!offPlatform && ["PAID", "PAYMENT_CONFIRMED", "IN_PROGRESS", "SHIPPED"].includes(order.status ?? "") && (
              <div className="mt-5 flex gap-3 rounded-xl bg-surface-brand-light/40 p-4">
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-text-brand" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text-primary">{t("escrowTitle")}</p>
                  <p className="mt-0.5 text-sm text-text-secondary">
                    {order.status === "PAID" || order.status === "PAYMENT_CONFIRMED" ? t("escrowPaid") : t("escrowInProgress")}
                  </p>
                </div>
              </div>
            )}
          </section>

          <section className={`${VENDOR_CARD} overflow-hidden`}>
            <h2 className={`${VENDOR_SECTION_TITLE} px-4 pt-4 sm:px-6 sm:pt-6`}>{t("items")}</h2>
            <ul className="mt-2 divide-y divide-border-subtle">
              {(order.items ?? []).map((item, idx) => (
                <li key={`${item.product_id}-${idx}`} className="flex gap-4 p-4 sm:px-6">
                  <span className={`grid size-12 shrink-0 place-items-center rounded-full ${ICON_CHIP_CLASS}`}>
                    <Package className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-base font-medium text-text-primary">
                      {productNames[item.product_id] ?? t("itemFallback")}
                    </p>
                    <p className="text-sm text-text-secondary">{t("quantity", { count: item.quantity })}</p>
                  </div>
                  <p className="shrink-0 text-right text-base font-medium text-text-primary">
                    {formatMinorExact(item.price ?? 0, item.currency ?? currency, locale)}
                  </p>
                </li>
              ))}
            </ul>
            <div className="flex justify-between gap-3 border-t border-border-subtle p-4 text-base font-semibold text-text-primary sm:px-6">
              <span>{t("total")}</span>
              <span>{formatMinorExact(order.total_amount ?? 0, currency, locale)}</span>
            </div>
          </section>

          {order.payment_method ? <OrderPaymentPanel order={order} onChanged={() => refetch()} /> : null}
        </div>

        <div className="min-w-0 space-y-4 lg:space-y-6">
          <section className={`${VENDOR_CARD} ${VENDOR_CARD_PAD}`}>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-text-secondary">
              <User className="size-4" aria-hidden="true" />
              {tIdentity("customer")}
            </h2>
            <p className="break-words text-base text-text-primary">{customerName}</p>
          </section>

          {order.tracking && (order.tracking.carrier || order.tracking.tracking_code || order.tracking.tracking_url) ? (
            <section className={`${VENDOR_CARD} ${VENDOR_CARD_PAD}`}>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-text-secondary">
                <Truck className="size-4" aria-hidden="true" />
                {t("tracking")}
              </h2>
              <div className="space-y-1 text-base text-text-primary">
                {order.tracking.carrier ? <p className="break-words">{order.tracking.carrier}</p> : null}
                {order.tracking.tracking_code ? <p className="break-words font-mono text-sm">{order.tracking.tracking_code}</p> : null}
                {order.tracking.tracking_url ? <ExternalLink url={order.tracking.tracking_url}>{t("trackingLink")}</ExternalLink> : null}
              </div>
            </section>
          ) : null}

          {order.cancellation_reason ? (
            <section className={`${VENDOR_CARD} ${VENDOR_CARD_PAD}`}>
              <h2 className="mb-3 text-sm font-medium text-text-secondary">{t("cancellationReason")}</h2>
              <p className="whitespace-pre-wrap break-words text-base text-text-primary">{order.cancellation_reason}</p>
            </section>
          ) : null}

          {order.shipping_address && (
            <section className={`${VENDOR_CARD} ${VENDOR_CARD_PAD}`}>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-text-secondary">
                <MapPin className="size-4" aria-hidden="true" />
                {t("deliveryAddress")}
              </h2>
              <p className="whitespace-pre-wrap break-words text-base text-text-primary">{order.shipping_address}</p>
            </section>
          )}

          {order.notes && (
            <section className={`${VENDOR_CARD} ${VENDOR_CARD_PAD}`}>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-text-secondary">
                <StickyNote className="size-4" aria-hidden="true" />
                {t("notes")}
              </h2>
              <p className="whitespace-pre-wrap break-words text-base text-text-primary">{order.notes}</p>
            </section>
          )}
        </div>
      </div>

      <ConfirmationModal
        open={declineModalOpen}
        onCancel={() => setDeclineModalOpen(false)}
        onConfirm={() => void handleDeclineConfirm()}
        title={t("declineTitle")}
        description={t("declineDescription")}
        cancelText={t("keepOrder")}
        confirmText={cancelling ? t("declining") : t("declineOrder")}
        confirmVariant="destructive"
      >
        <div className="mt-2">
          <label htmlFor="decline-reason" className={VENDOR_LABEL}>
            {t("declineReason")}
          </label>
          <input
            id="decline-reason"
            type="text"
            value={declineReason}
            onChange={(e) => setDeclineReason(e.target.value)}
            placeholder={t("declineReasonPlaceholder")}
            className={VENDOR_INPUT}
          />
        </div>
      </ConfirmationModal>
    </div>
  );
}
