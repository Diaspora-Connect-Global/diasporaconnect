"use client";
import { useMemo } from "react";
import { useQuery } from "@apollo/client/react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronRight, Coins, PackageCheck, Receipt, ShoppingBag } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { GET_VENDOR_DASHBOARD, LIST_VENDOR_ORDERS } from "@/services/gql/vendor";
import type { GetVendorDashboardResponse, ListVendorOrdersResponse } from "@/services/gql/types/vendor";
import { circleUserDisplayName, useCircleUsers } from "@/hooks/useCircleUsers";
import { formatMinorExact } from "@/lib/compensation";
import PageLoader from "@/components/custom/PageLoader";
import { EmptyState } from "@/components/feedback";
import { ICON_CHIP_CLASS } from "@/components/more/MoreLinkCard";
import {
  VENDOR_BTN_PRIMARY,
  VENDOR_CARD,
  VENDOR_LINK,
  VENDOR_SECTION_TITLE,
  VendorScreenHeading,
} from "@/components/vendors/shell";
import { OrderList } from "@/components/vendors/orders/OrderList";
import { OrderStatusPill } from "@/components/vendors/orders/OrderStatusPill";
import { useVendorEarnings } from "@/components/vendors/useVendorEarnings";

export default function OverviewPage() {
  const t = useTranslations("vendors.overview");
  const tOrders = useTranslations("vendors.orders");
  const tShell = useTranslations("vendors.shell");
  const tIdentity = useTranslations("common.identity");
  const locale = useLocale();

  const {
    data: dashboardData,
    loading: dashboardLoading,
    error: dashboardError,
    refetch: refetchDashboard,
  } = useQuery<GetVendorDashboardResponse>(GET_VENDOR_DASHBOARD);
  // Recent orders (no status filter): the query takes one status, so it cannot express
  // "needs my action" (paid + in progress); an honest "Recent orders" beats a half-right filter.
  const { data: ordersData, loading: ordersLoading } = useQuery<ListVendorOrdersResponse>(LIST_VENDOR_ORDERS, {
    variables: { limit: 5, offset: 0 },
  });

  const figures = useVendorEarnings();
  const dashboard = dashboardData?.getVendorDashboard ?? null;
  const orders = useMemo(() => ordersData?.listVendorOrders?.items ?? [], [ordersData]);
  const { usersById: buyersById } = useCircleUsers(useMemo(() => orders.map((o) => o.buyerId), [orders]));

  if ((dashboardLoading && !dashboardData) || (ordersLoading && !ordersData)) {
    return <PageLoader />;
  }

  // Never show 0 as if real: a failed or null dashboard shows an em dash and a retry.
  const dashboardFailed = !dashboard;
  const dash = "—";
  const count = new Intl.NumberFormat(locale);
  // Older gateways carry no currency: a plain 2-decimal number (minor / 100).
  const legacyEarnings = (minor: number) =>
    new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(minor / 100);
  // Earnings per currency, totalled in the viewer's Settings currency. If a rate is
  // missing there is no total: each currency is listed instead of a mixed sum.
  const { earnings } = figures;
  const earningsValue = figures.available
    ? earnings.total !== null
      ? earnings.approximate
        ? t("approxAmount", { amount: earnings.total })
        : earnings.total
      : earnings.converting
        ? dash
        : earnings.perCurrency.join(" · ")
    : dashboard
      ? legacyEarnings(dashboard.totalEarnings)
      : dash;
  const earningsCaption =
    figures.available && earnings.approximate
      ? t("earningsConverted", { amounts: earnings.perCurrency.join(", ") })
      : t("earningsCaption");

  const stats = [
    {
      id: "sales",
      icon: ShoppingBag,
      label: t("sales"),
      value: dashboard ? count.format(dashboard.totalSales) : dash,
      caption: t("salesCaption"),
    },
    {
      id: "orders",
      icon: PackageCheck,
      label: t("orders"),
      // Orders in progress once the gateway reports them; completed orders before that.
      value:
        figures.openOrders !== null
          ? count.format(figures.openOrders)
          : dashboard
            ? count.format(dashboard.completedOrders)
            : dash,
      caption: figures.openOrders !== null ? t("openOrdersCaption") : t("ordersCaption"),
    },
    {
      id: "earnings",
      icon: Coins,
      label: t("earnings"),
      value: earningsValue,
      caption: earningsCaption,
    },
  ];

  const rows = orders.map((o) => ({
    id: o.id,
    date: new Date(o.createdAt).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" }),
    customer: circleUserDisplayName(buyersById[o.buyerId], tIdentity("unknownUser")),
    amount: formatMinorExact(o.totalAmount, o.currency, locale),
    badge: <OrderStatusPill status={o.status} />,
  }));

  return (
    <div className="space-y-6">
      <VendorScreenHeading title={t("title")} subtitle={t("subtitle")} />

      <section aria-label={t("title")}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {stats.map(({ id, icon: Icon, label, value, caption }) => (
            <div key={id} className={`${VENDOR_CARD} p-4 sm:p-5`}>
              <div className="flex items-center gap-3">
                <span className={`grid size-10 shrink-0 place-items-center rounded-full ${ICON_CHIP_CLASS}`}>
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-medium text-text-secondary">{label}</h2>
              </div>
              <p className="mt-3 break-words text-2xl font-bold text-text-primary sm:text-3xl">{value}</p>
              <p className="mt-1 text-sm text-text-secondary">{caption}</p>
            </div>
          ))}
        </div>
        {dashboardFailed ? (
          <p role="status" className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-text-secondary">
            {dashboardError ? t("loadFailed") : t("noFigures")}
            <button type="button" onClick={() => void refetchDashboard()} className={VENDOR_LINK}>
              {t("retry")}
            </button>
          </p>
        ) : null}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className={VENDOR_SECTION_TITLE}>{t("recentOrders")}</h2>
          <Link href="/vendors/orders" prefetch={false} className={VENDOR_LINK}>
            {t("seeAll")}
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        {rows.length > 0 ? (
          <OrderList
            rows={rows}
            labels={{
              customer: tOrders("customer"),
              date: tOrders("date"),
              amount: tOrders("amount"),
              status: tOrders("status"),
              actions: tOrders("actions"),
              viewOrder: tOrders("viewOrder"),
            }}
          />
        ) : (
          <div className={VENDOR_CARD}>
            <EmptyState
              icon={Receipt}
              size="sm"
              title={t("emptyTitle")}
              description={t("emptyDescription")}
              action={
                <Link href="/vendors/products/add-product" prefetch={false} className={VENDOR_BTN_PRIMARY}>
                  {tShell("addProduct")}
                </Link>
              }
            />
          </div>
        )}
      </section>
    </div>
  );
}
