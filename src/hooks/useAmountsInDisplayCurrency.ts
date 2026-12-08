"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale } from "next-intl";
import { useApolloClient } from "@apollo/client/react";
import { CONVERT_CURRENCY } from "@/services/gql/marketplace";
import { useDisplayCurrency } from "@/hooks/useDisplayCurrency";
import { formatMinorExact } from "@/lib/compensation";

export interface CurrencyAmountMinor {
  currency: string;
  /** Integer minor units of `currency`. */
  amountMinor: number;
}

type ConvertCurrencyData = {
  convertCurrency: { success: boolean; converted_amount: number; to_currency: string };
};

export interface AmountsInDisplayCurrency {
  /** The total in the viewer's display currency, or null while converting / when a rate is missing. */
  total: string | null;
  /** True when at least one amount was converted (the total is an estimate at today's rate). */
  approximate: boolean;
  /** Each amount in its own (settlement) currency: the fallback, and the honest caption under an estimate. */
  perCurrency: string[];
  converting: boolean;
  displayCurrency: string;
}

/**
 * Money held in several currencies, shown in the currency the viewer chose in
 * Settings (`useDisplayCurrency`). Display only: nothing here changes what is
 * settled or paid out, which stays in each amount's own currency.
 *
 * Amounts already in the display currency are added as they are; the others go
 * through the marketplace `convertCurrency` rate (integer minor units in and
 * out). If any rate is missing, there is no total: callers show `perCurrency`,
 * never a sum that silently mixes currencies.
 */
export function useAmountsInDisplayCurrency(amounts: CurrencyAmountMinor[] | null | undefined): AmountsInDisplayCurrency {
  const apolloClient = useApolloClient();
  const locale = useLocale();
  const { currency: displayCurrency } = useDisplayCurrency();

  // Merge per currency and drop anything that is not a safe integer.
  const merged = useMemo(() => {
    const byCurrency = new Map<string, number>();
    for (const a of amounts ?? []) {
      const code = (a.currency || "").trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(code) || !Number.isSafeInteger(a.amountMinor)) continue;
      byCurrency.set(code, (byCurrency.get(code) ?? 0) + a.amountMinor);
    }
    return [...byCurrency.entries()].map(([currency, amountMinor]) => ({ currency, amountMinor }));
  }, [amounts]);
  const key = JSON.stringify(merged);

  const [state, setState] = useState<{ key: string; total: number | null; approximate: boolean }>({
    key: "",
    total: null,
    approximate: false,
  });

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      let total = 0;
      let approximate = false;
      for (const { currency, amountMinor } of merged) {
        if (currency === displayCurrency || amountMinor === 0) {
          total += currency === displayCurrency ? amountMinor : 0;
          continue;
        }
        try {
          const { data } = await apolloClient.query<ConvertCurrencyData>({
            query: CONVERT_CURRENCY,
            variables: { amount: amountMinor, from_currency: currency, to_currency: displayCurrency },
            fetchPolicy: "no-cache",
          });
          const r = data?.convertCurrency;
          if (!r?.success || !Number.isFinite(r.converted_amount)) throw new Error("no rate");
          total += Math.round(r.converted_amount);
          approximate = true;
        } catch {
          if (!cancelled) setState({ key: `${key}|${displayCurrency}`, total: null, approximate: false });
          return;
        }
      }
      if (!cancelled) setState({ key: `${key}|${displayCurrency}`, total, approximate });
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [apolloClient, merged, key, displayCurrency]);

  const current = state.key === `${key}|${displayCurrency}`;
  const perCurrency = merged.map(({ currency, amountMinor }) => formatMinorExact(amountMinor, currency, locale));

  return {
    total: current && state.total !== null ? formatMinorExact(state.total, displayCurrency, locale) : null,
    approximate: current && state.approximate,
    perCurrency,
    converting: !current,
    displayCurrency,
  };
}
