"use client";
import React, { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery } from "@apollo/client/react";
import { toast } from "sonner";
import { Receipt } from "lucide-react";
import { circleUserDisplayName, useCircleUsers } from "@/hooks/useCircleUsers";
import { LIST_VENDOR_ORDERS } from "@/services/gql/vendor";
import type { ListVendorOrdersResponse, OrderStatus } from "@/services/gql/types/vendor";
import { CONFIRM_ORDER_DELIVERY } from "@/services/gql/marketplace";
import type { ConfirmOrderDeliveryResponse } from "@/services/gql/types/marketplace";
import { formatMinorExact } from "@/lib/compensation";
import { AddListingCta } from "@/components/vendors/offering";
import PageLoader from "@/components/custom/PageLoader";
import { EmptyState, ErrorState } from "@/components/feedback";
import { VENDOR_CARD, VENDOR_INPUT, VENDOR_LINK, VendorScreenHeading } from "@/components/vendors/shell";
import { OrderList } from "@/components/vendors/orders/OrderList";
import { OrderPager } from "@/components/vendors/orders/OrderPager";
import { OrderStatusPill } from "@/components/vendors/orders/OrderStatusPill";
import { OrderToolbar } from "@/components/vendors/orders/OrderToolbar";
import { AwaitingConfirmationPill, PaymentMethodChip, PaymentStatusPill } from "@/components/vendors/commerce/PaymentChips";

const STATUS_FILTERS: { value: OrderStatus; key: string }[] = [
  { value: "CREATED", key: "awaitingPayment" },
  { value: "PAID", key: "paid" },
  { value: "IN_PROGRESS", key: "inProgress" },
  { value: "SHIPPED", key: "inTransit" },
  { value: "DELIVERED", key: "delivered" },
  { value: "COMPLETED", key: "completed" },
  { value: "CANCELLED", key: "cancelled" },
  { value: "DISPUTED", key: "disputed" },
  { value: "REFUNDED", key: "refunded" },
];

const PAYMENT_FILTERS = ["UNPAID", "PENDING", "PARTIALLY_PAID", "PAID", "REFUNDED"] as const;

export default function OrdersPage() {
  const t = useTranslations("vendors.orders");
  const tPay = useTranslations("vendors.orders.payment");
  const tCommon = useTranslations("common");
  const tIdentity = useTranslations("common.identity");
  const locale = useLocale();
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [deliveryFilter, setDeliveryFilter] = useState<string>("all");
  const [paymentFilter, setPaymentFilter] = useState<string>("all");
  const [rowsPerPage, setRowsPerPage] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);
  const [optimisticStatuses, setOptimisticStatuses] = useState<Record<string, OrderStatus>>({});
  const offset = (currentPage - 1) * rowsPerPage;
  const { data, loading, error, refetch } = useQuery<ListVendorOrdersResponse>(LIST_VENDOR_ORDERS, {
    variables: {
      status: deliveryFilter === "all" ? undefined : deliveryFilter,
      paymentStatus: paymentFilter === "all" ? undefined : paymentFilter,
      limit: rowsPerPage,
      offset,
    },
  });
  const [confirmOrderDelivery] = useMutation<ConfirmOrderDeliveryResponse>(CONFIRM_ORDER_DELIVERY);

  const items = useMemo(() => data?.listVendorOrders?.items ?? [], [data]);
  const { usersById: buyersById } = useCircleUsers(useMemo(() => items.map((o) => o.buyerId), [items]));

  const canConfirmDelivery = (status: OrderStatus): boolean => status === "IN_PROGRESS";

  const handleConfirmDelivery = async (orderId: string) => {
    if (confirmingOrderId) return;

    const previousStatus = items.find((order) => order.id === orderId)?.status;
    const current = optimisticStatuses[orderId] ?? previousStatus;
    if (!previousStatus || !current || !canConfirmDelivery(current)) return;

    setConfirmingOrderId(orderId);
    setOptimisticStatuses((prev) => ({ ...prev, [orderId]: "DELIVERED" }));

    try {
      const res = await confirmOrderDelivery({ variables: { order_id: orderId } });
      const result = res.data?.confirmOrderDelivery;
      const failed = !result?.success || Boolean((res as { error?: unknown }).error);
      if (failed) {
        setOptimisticStatuses((prev) => ({ ...prev, [orderId]: previousStatus }));
        toast.error(result?.message || t("confirmFailed"));
        return;
      }

      toast.success(result.message || t("deliveryConfirmed"));
      await refetch();
    } catch (err) {
      setOptimisticStatuses((prev) => ({ ...prev, [orderId]: previousStatus }));
      toast.error(err instanceof Error ? err.message : t("confirmFailed"));
    } finally {
      setConfirmingOrderId(null);
    }
  };

  const rows = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return items
      .map((order) => ({
        id: order.id,
        status: optimisticStatuses[order.id] ?? order.status,
        date: new Date(order.createdAt).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" }),
        customer: circleUserDisplayName(buyersById[order.buyerId], tIdentity("unknownUser")),
        amount: formatMinorExact(order.totalAmount, order.currency, locale),
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        pendingReports: order.pendingPaymentReports,
      }))
      .filter((r) => !needle || r.customer.toLowerCase().includes(needle));
  }, [items, optimisticStatuses, buyersById, tIdentity, locale, searchQuery]);

  const totalCount = data?.listVendorOrders?.totalCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / rowsPerPage));

  if (loading && !data) {
    return <PageLoader />;
  }

  const listRows = rows.map((r) => ({
    id: r.id,
    date: r.date,
    customer: r.customer,
    amount: r.amount,
    badge: <OrderStatusPill status={r.status} offPlatform={Boolean(r.paymentMethod) && r.paymentMethod !== "PLATFORM"} />,
    payment:
      r.paymentMethod || r.paymentStatus ? (
        <>
          <PaymentMethodChip method={r.paymentMethod} />
          <PaymentStatusPill status={r.paymentStatus} />
          <AwaitingConfirmationPill count={r.pendingReports} />
        </>
      ) : undefined,
    action: canConfirmDelivery(r.status) ? (
      <button
        type="button"
        disabled={confirmingOrderId === r.id}
        onClick={() => void handleConfirmDelivery(r.id)}
        className={`${VENDOR_LINK} min-h-9 disabled:cursor-not-allowed disabled:opacity-60`}
      >
        {confirmingOrderId === r.id ? t("confirming") : t("confirmDelivery")}
      </button>
    ) : undefined,
  }));

  const filtered = deliveryFilter !== "all" || paymentFilter !== "all" || searchQuery.trim() !== "";

  return (
    <div className="space-y-6">
      <VendorScreenHeading title={t("title")} subtitle={t("subtitle")} />

      <OrderToolbar
        search={searchQuery}
        onSearch={setSearchQuery}
        placeholder={t("searchPlaceholder")}
      >
        <select
          value={deliveryFilter}
          onChange={(e) => {
            setDeliveryFilter(e.target.value);
            setCurrentPage(1);
          }}
          className={`${VENDOR_INPUT} !w-auto`}
          aria-label={t("deliveryStatus")}
        >
          <option value="all">{t("allStatuses")}</option>
          {STATUS_FILTERS.map((s) => (
            <option key={s.value} value={s.value}>
              {t(s.key)}
            </option>
          ))}
        </select>
        <select
          value={paymentFilter}
          onChange={(e) => {
            setPaymentFilter(e.target.value);
            setCurrentPage(1);
          }}
          className={`${VENDOR_INPUT} !w-auto`}
          aria-label={tPay("filterLabel")}
        >
          <option value="all">{tPay("allPayments")}</option>
          {PAYMENT_FILTERS.map((s) => (
            <option key={s} value={s}>
              {tPay(`status.${s}`)}
            </option>
          ))}
        </select>
      </OrderToolbar>

      {error && !data ? (
        <div className={VENDOR_CARD}>
          <ErrorState
            size="sm"
            title={t("loadFailedTitle")}
            description={t("loadFailedDescription")}
            retryLabel={t("retry")}
            onRetry={() => void refetch()}
          />
        </div>
      ) : listRows.length > 0 ? (
        <>
          <OrderList
            rows={listRows}
            labels={{
              customer: t("customer"),
              date: t("date"),
              amount: t("amount"),
              status: t("status"),
              actions: t("actions"),
              viewOrder: t("viewOrder"),
              payment: tPay("column"),
            }}
          />
          <OrderPager
            rowsPerPage={rowsPerPage}
            onRowsPerPage={(n) => {
              setRowsPerPage(n);
              setCurrentPage(1);
            }}
            page={currentPage}
            totalPages={totalPages}
            onPage={setCurrentPage}
            labels={{
              rowsPerPage: t("rowsPerPage"),
              page: t("page", { current: currentPage, total: totalPages }),
              previous: tCommon("previousPage"),
              next: tCommon("nextPage"),
            }}
          />
        </>
      ) : (
        <div className={VENDOR_CARD}>
          <EmptyState
            icon={Receipt}
            size="sm"
            title={t("noOrdersFound")}
            description={filtered ? t("noOrdersFiltered") : t("noOrdersDescription")}
            action={
              filtered ? undefined : (
                <AddListingCta />
              )
            }
          />
        </div>
      )}
    </div>
  );
}
