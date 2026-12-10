'use client';

import { useCallback, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import {
  CONFIRM_ORDER_PAYMENT,
  MARK_ORDER_PROCESSING,
  MARK_ORDER_REFUNDED,
  MARK_ORDER_SHIPPED,
  RECORD_ORDER_PAYMENT,
  REJECT_ORDER_PAYMENT,
  VOID_ORDER_PAYMENT,
} from '@/services/gql/commerceVendor';
import type { PaymentKind, VendorOrderResponse } from '@/services/gql/types/commerceVendor';

import { refusalFromThrown, refusalOf } from './outcome';
import { useCommerceError } from './useCommerceError';

/**
 * The vendor's payment and fulfilment mutations on one order. Every action checks the refusal
 * BEFORE it toasts success (Apollo resolves refused mutations), maps the error code to a
 * translated message, refetches the order on success and returns whether it worked.
 */
export function useOrderActions(orderId: string, onDone: () => Promise<unknown> | void) {
  const t = useTranslations('vendors.orders.payment');
  const commerceError = useCommerceError();
  const [busy, setBusy] = useState(false);

  const [record] = useMutation<{ recordOrderPayment: VendorOrderResponse }>(RECORD_ORDER_PAYMENT);
  const [confirm] = useMutation<{ confirmOrderPayment: VendorOrderResponse }>(CONFIRM_ORDER_PAYMENT);
  const [reject] = useMutation<{ rejectOrderPayment: VendorOrderResponse }>(REJECT_ORDER_PAYMENT);
  const [voidPayment] = useMutation<{ voidOrderPayment: VendorOrderResponse }>(VOID_ORDER_PAYMENT);
  const [refund] = useMutation<{ markOrderRefunded: VendorOrderResponse }>(MARK_ORDER_REFUNDED);
  const [processing] = useMutation<{ markOrderProcessing: VendorOrderResponse }>(MARK_ORDER_PROCESSING);
  const [shipped] = useMutation<{ markOrderShipped: VendorOrderResponse }>(MARK_ORDER_SHIPPED);

  const run = useCallback(
    async (
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      call: () => Promise<any>,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      selector: (d: any) => unknown,
      successKey: string,
      failKey: string,
    ): Promise<boolean> => {
      if (busy) return false;
      setBusy(true);
      try {
        const result = await call();
        const refusal = refusalOf(result, selector);
        if (refusal) {
          toast.error(commerceError(refusal, t(failKey)));
          return false;
        }
        toast.success(t(successKey));
        await onDone();
        return true;
      } catch (err) {
        toast.error(commerceError(refusalFromThrown(err), t(failKey)));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [busy, commerceError, onDone, t],
  );

  return {
    busy,
    recordPayment: (v: { amountMinor: number; kind: PaymentKind; reference?: string; note?: string; idempotencyKey: string }) =>
      run(
        () =>
          record({
            variables: {
              input: {
                order_id: orderId,
                amount_minor: v.amountMinor,
                kind: v.kind,
                reference: v.reference || undefined,
                note: v.note || undefined,
                idempotency_key: v.idempotencyKey,
              },
            },
          }),
        (d) => d.recordOrderPayment,
        'recorded',
        'recordFailed',
      ),
    confirmPayment: (paymentId: string) =>
      run(() => confirm({ variables: { order_id: orderId, payment_id: paymentId } }), (d) => d.confirmOrderPayment, 'confirmed', 'confirmFailed'),
    rejectPayment: (paymentId: string, reason: string) =>
      run(() => reject({ variables: { order_id: orderId, payment_id: paymentId, reason } }), (d) => d.rejectOrderPayment, 'rejected', 'rejectFailed'),
    voidPayment: (paymentId: string, reason: string) =>
      run(() => voidPayment({ variables: { order_id: orderId, payment_id: paymentId, reason } }), (d) => d.voidOrderPayment, 'voided', 'voidFailed'),
    markRefunded: (note?: string) =>
      run(() => refund({ variables: { order_id: orderId, note: note || undefined } }), (d) => d.markOrderRefunded, 'refunded', 'refundFailed'),
    markProcessing: () => run(() => processing({ variables: { order_id: orderId } }), (d) => d.markOrderProcessing, 'processingDone', 'processingFailed'),
    markShipped: (v: { carrier?: string; trackingCode?: string; trackingUrl?: string }) =>
      run(
        () =>
          shipped({
            variables: {
              order_id: orderId,
              carrier: v.carrier || undefined,
              tracking_code: v.trackingCode || undefined,
              tracking_url: v.trackingUrl || undefined,
            },
          }),
        (d) => d.markOrderShipped,
        'shippedDone',
        'shippedFailed',
      ),
  };
}
