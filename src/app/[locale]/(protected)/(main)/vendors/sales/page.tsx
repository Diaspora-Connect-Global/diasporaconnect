"use client";
import React, { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@apollo/client/react";
import { Coins } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { circleUserDisplayName, useCircleUsers } from "@/hooks/useCircleUsers";
import { LIST_VENDOR_ORDERS } from "@/services/gql/vendor";
import type { ListVendorOrdersResponse, OrderStatus } from "@/services/gql/types/vendor";
import { formatMinorExact } from "@/lib/compensation";
import PageLoader from "@/components/custom/PageLoader";
import { EmptyState, ErrorState } from "@/components/feedback";
import { VENDOR_BTN_PRIMARY, VENDOR_CARD, VENDOR_INPUT, VendorScreenHeading } from "@/components/vendors/shell";
import { OrderList } from "@/components/vendors/orders/OrderList";
import { OrderPager } from "@/components/vendors/orders/OrderPager";
import { OrderStatusPill, StatusPill } from "@/components/vendors/orders/OrderStatusPill";
import { OrderToolbar } from "@/components/vendors/orders/OrderToolbar";

// Paid and not yet released. An order awaiting payment (CREATED) holds no money yet.
const ESCROW_STATUSES: OrderStatus[] = ["PAID", "PAYMENT_CONFIRMED", "IN_PROGRESS", "SHIPPED", "DELIVERED"];
const PAID_STATUSES: OrderStatus[] = ["COMPLETED"];

function getPayoutStatus(status: OrderStatus): "paid" | "in-escrow" | "other" {
  if (PAID_STATUSES.includes(status)) return "paid";
  if (ESCROW_STATUSES.includes(status)) return "in-escrow";
  return "other";
}

export default function SalesDashboard() {
  const t = useTranslations("vendors.sales");
  const tOrders = useTranslations("vendors.orders");
  const tCommon = useTranslations("common");
  const tIdentity = useTranslations("common.identity");
  const tShell = useTranslations("vendors.shell");
  const locale = useLocale();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all-status");
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const offset = (currentPage - 1) * rowsPerPage;

  const apiStatus =
    statusFilter === "paid" ? "COMPLETED" : statusFilter === "in-escrow" ? "IN_PROGRESS" : undefined;

  const { data, loading, error, refetch } = useQuery<ListVendorOrdersResponse>(LIST_VENDOR_ORDERS, {
    variables: { status: apiStatus, limit: rowsPerPage, offset },
    fetchPolicy: "cache-and-network",
  });

  const allOrders = useMemo(() => data?.listVendorOrders?.items ?? [], [data]);
  // Buyers are shown (and searched) by name, resolved from their profiles, never by id.
  const { usersById: buyersById } = useCircleUsers(useMemo(() => allOrders.map((o) => o.buyerId), [allOrders]));
  const totalCount = data?.listVendorOrders?.totalCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / rowsPerPage));

  if (loading && !data) {
    return <PageLoader />;
  }

  const needle = searchTerm.trim().toLowerCase();
  const rows = allOrders
    .map((order) => {
      const payout = getPayoutStatus(order.status);
      return {
        id: order.id,
        customer: circleUserDisplayName(buyersById[order.buyerId], tIdentity("unknownUser")),
        date: new Date(order.createdAt).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" }),
        amount: formatMinorExact(order.totalAmount, order.currency, locale),
        badge:
          payout === "other" ? (
            <OrderStatusPill status={order.status} />
          ) : payout === "paid" ? (
            <StatusPill tone="success">{t("paid")}</StatusPill>
          ) : (
            <StatusPill tone="warning">{t("inEscrow")}</StatusPill>
          ),
      };
    })
    .filter((r) => !needle || r.customer.toLowerCase().includes(needle));

  const filtered = statusFilter !== "all-status" || needle !== "";

  return (
    <div className="space-y-6">
      <VendorScreenHeading title={t("title")} subtitle={t("subtitle")} />

      <OrderToolbar
        search={searchTerm}
        onSearch={(v) => {
          setSearchTerm(v);
          setCurrentPage(1);
        }}
        placeholder={t("searchPlaceholder")}
      >
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setCurrentPage(1);
          }}
          className={`${VENDOR_INPUT} !w-auto`}
          aria-label={t("payoutStatus")}
        >
          <option value="all-status">{t("payoutStatus")}</option>
          <option value="paid">{t("paid")}</option>
          <option value="in-escrow">{t("inEscrow")}</option>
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
      ) : rows.length > 0 ? (
        <>
          <OrderList
            rows={rows}
            labels={{
              customer: t("customer"),
              date: t("date"),
              amount: t("amount"),
              status: t("payoutStatus"),
              actions: t("actions"),
              viewOrder: t("viewOrder"),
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
            options={[10, 25, 50, 100]}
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
            icon={Coins}
            size="sm"
            title={t("noSalesFound")}
            description={filtered ? tOrders("noOrdersFiltered") : t("noSalesDescription")}
            action={
              filtered ? undefined : (
                <Link href="/vendors/products/add-product" prefetch={false} className={VENDOR_BTN_PRIMARY}>
                  {tShell("addProduct")}
                </Link>
              )
            }
          />
        </div>
      )}
    </div>
  );
}
