"use client";

import { useQuery } from "@apollo/client/react";
import { GET_VENDOR_EARNINGS } from "@/services/gql/vendor";
import type { GetVendorEarningsResponse } from "@/services/gql/types/vendor";
import { useAmountsInDisplayCurrency, type AmountsInDisplayCurrency } from "@/hooks/useAmountsInDisplayCurrency";

export interface VendorEarnings {
  /** False while loading, or when the gateway cannot answer these figures (callers fall back). */
  available: boolean;
  /** Orders from awaiting payment through delivered. */
  openOrders: number | null;
  /** The currencies the vendor has completed orders in (what a payout can be made in). */
  currencies: string[];
  /** Completed earnings, totalled in the viewer's Settings currency. */
  earnings: AmountsInDisplayCurrency;
  loading: boolean;
}

/**
 * Seller earnings for the overview and payouts screens, shown in the currency the
 * viewer picked in Settings. Settlement is untouched: each amount is still held
 * and paid out in its own currency.
 */
export function useVendorEarnings(): VendorEarnings {
  const { data, loading } = useQuery<GetVendorEarningsResponse>(GET_VENDOR_EARNINGS);
  const figures = data?.getVendorDashboard ?? null;
  const list = Array.isArray(figures?.earningsByCurrency) ? figures.earningsByCurrency : null;
  const earnings = useAmountsInDisplayCurrency(list);
  const currencies = [
    ...new Set(
      (list ?? [])
        .map((e) => (e.currency || "").trim().toUpperCase())
        .filter((c) => /^[A-Z]{3}$/.test(c)),
    ),
  ];

  return {
    available: !!figures && list !== null,
    openOrders: figures && Number.isSafeInteger(figures.openOrders) ? figures.openOrders : null,
    currencies,
    earnings,
    loading: loading && !data,
  };
}
