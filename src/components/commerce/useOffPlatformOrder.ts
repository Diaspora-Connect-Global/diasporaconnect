'use client';

import { useCallback, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { CREATE_PRODUCT_ORDER_COMMERCE, CREATE_SERVICE_ORDER_COMMERCE } from '@/services/gql/commerce';
import type { CommerceCreateOrderData, OffPlatformMethod } from '@/services/gql/types/commerce';
import { buildCheckoutPlan } from '@/lib/marketplaceCheckout';
import type { CartItem, ShippingAddress } from '@/app/[locale]/(protected)/(main)/marketplace/_components/types';
import { useCommerceErrorText } from './errors';
import { newIdempotencyKey } from './format';

const SILENT = { context: { silentErrors: true } } as const;

export type OffPlatformResult = { ok: true; orderNumbers: string[] } | { ok: false; message: string };

/**
 * Places the orders of a cart with an off-platform method: no payment intent, no Paystack/Stripe step.
 * Each planned order keeps one idempotency key for as long as its inputs are unchanged, so a double
 * click or a retry after a dropped answer returns the first order instead of making a second.
 * Orders already created stay created: a retry skips them.
 */
export function useOffPlatformOrder() {
  const [createProduct] = useMutation<CommerceCreateOrderData>(CREATE_PRODUCT_ORDER_COMMERCE, SILENT);
  const [createService] = useMutation<CommerceCreateOrderData>(CREATE_SERVICE_ORDER_COMMERCE, SILENT);
  const errorText = useCommerceErrorText();
  const keys = useRef(new Map<string, string>());
  const done = useRef(new Map<string, string>());
  const inFlight = useRef(false);
  const [placing, setPlacing] = useState(false);

  const place = useCallback(
    async (args: { cart: CartItem[]; method: OffPlatformMethod; shippingAddress?: ShippingAddress }): Promise<OffPlatformResult> => {
      if (inFlight.current) return { ok: false, message: '' };
      inFlight.current = true;
      setPlacing(true);
      try {
        // Reuses the card checkout's plan (one order per vendor, one per service unit); the plan's
        // `credit` method only matters for Paystack mobile money, which is not used here.
        const plan = buildCheckoutPlan(args.cart, { method: 'credit', shippingAddress: args.shippingAddress });
        if (!plan.ok) return { ok: false, message: errorText(null, 'order') };
        for (const order of plan.orders) {
          if (done.current.has(order.key)) continue;
          let key = keys.current.get(order.key);
          if (!key) {
            key = newIdempotencyKey();
            keys.current.set(order.key, key);
          }
          const input = { ...order.input, payment_method: args.method, idempotency_key: key };
          // A refused mutation RESOLVES under errorPolicy 'all': check `error` and `success`.
          const { data, error } =
            order.kind === 'product'
              ? await createProduct({ variables: { input } })
              : await createService({ variables: { input } });
          const reply = order.kind === 'product' ? data?.createProductOrder : data?.createServiceOrder;
          if (error || !reply?.success || !reply.order) return { ok: false, message: errorText(error, 'order') };
          done.current.set(order.key, reply.order.order_number ?? '');
        }
        return { ok: true, orderNumbers: [...done.current.values()].filter(Boolean) };
      } catch (e) {
        return { ok: false, message: errorText(e, 'order') };
      } finally {
        inFlight.current = false;
        setPlacing(false);
      }
    },
    [createProduct, createService, errorText],
  );

  return { place, placing };
}
