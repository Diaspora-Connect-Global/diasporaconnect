'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Field } from '@/components/vendors/catalog';
import { VENDOR_BTN_DANGER, VENDOR_BTN_PRIMARY, VENDOR_BTN_SECONDARY, VENDOR_INPUT } from '@/components/vendors/shell';
import type { VendorOrderDetail } from '@/services/gql/types/commerceVendor';

import { ConfirmDialog } from './ConfirmDialog';
import { checkPaymentUrl } from './paymentLink';
import { useOrderActions } from './useOrderActions';

interface Props {
  order: VendorOrderDetail;
  onChanged: () => Promise<unknown> | void;
  /** The existing "mark delivered" handler (confirmOrderDelivery). */
  onDeliver: () => void;
  /** Opens the existing cancel dialog (cancelMarketplaceOrder). */
  onCancel: () => void;
  delivering: boolean;
  cancelling: boolean;
}

const BEFORE_DELIVERY = ['CREATED', 'PAID', 'IN_PROGRESS', 'SHIPPED'];

/**
 * Fulfilment buttons for an off-platform order, shown only for the transitions the spec allows
 * (3.5): processing from CREATED; shipped from CREATED or IN_PROGRESS (products); delivered from
 * IN_PROGRESS or SHIPPED; cancel any time before delivery. A pre-order that has not launched can
 * only be cancelled.
 */
export function OrderFulfilmentBar({ order, onChanged, onDeliver, onCancel, delivering, cancelling }: Props) {
  const t = useTranslations('vendors.orders.fulfilment');
  const actions = useOrderActions(order.id, onChanged);
  const [shipOpen, setShipOpen] = useState(false);
  const [carrier, setCarrier] = useState('');
  const [code, setCode] = useState('');
  const [url, setUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);

  const status = order.status ?? '';
  const waitingForLaunch = order.order_kind === 'PRE_ORDER' && !order.preorder_converted_at;
  const isService = (order.order_type ?? '').toUpperCase().includes('SERVICE');

  const canProcess = !waitingForLaunch && status === 'CREATED';
  const canShip = !waitingForLaunch && !isService && (status === 'CREATED' || status === 'IN_PROGRESS');
  const canDeliver = !waitingForLaunch && (status === 'IN_PROGRESS' || status === 'SHIPPED');
  const canCancel = BEFORE_DELIVERY.includes(status);

  const submitShip = async () => {
    if (url.trim()) {
      const problem = checkPaymentUrl(url);
      if (problem) {
        setUrlError(t(`urlProblem.${problem === 'empty' ? 'format' : problem}`));
        return;
      }
    }
    setUrlError(null);
    if (await actions.markShipped({ carrier: carrier.trim(), trackingCode: code.trim(), trackingUrl: url.trim() })) {
      setShipOpen(false);
      setCarrier('');
      setCode('');
      setUrl('');
    }
  };

  if (!canProcess && !canShip && !canDeliver && !canCancel) return null;

  return (
    <>
      {canProcess ? (
        <button type="button" className={VENDOR_BTN_SECONDARY} disabled={actions.busy} onClick={() => void actions.markProcessing()}>
          {t('markProcessing')}
        </button>
      ) : null}
      {canShip ? (
        <button type="button" className={VENDOR_BTN_SECONDARY} disabled={actions.busy} onClick={() => setShipOpen(true)}>
          {t('markShipped')}
        </button>
      ) : null}
      {canDeliver ? (
        <button type="button" className={VENDOR_BTN_PRIMARY} disabled={delivering} onClick={onDeliver}>
          {delivering ? t('delivering') : t('markDelivered')}
        </button>
      ) : null}
      {canCancel ? (
        <button type="button" className={VENDOR_BTN_DANGER} disabled={cancelling} onClick={onCancel}>
          {t('cancel')}
        </button>
      ) : null}

      <ConfirmDialog
        open={shipOpen}
        title={t('shipDialog.title')}
        description={t('shipDialog.description')}
        confirmLabel={actions.busy ? t('saving') : t('shipDialog.confirm')}
        cancelLabel={t('shipDialog.cancel')}
        busy={actions.busy}
        onCancel={() => setShipOpen(false)}
        onConfirm={() => void submitShip()}
      >
        <div className="space-y-3">
          <Field id="ship-carrier" label={t('shipDialog.carrier')} hint={t('optional')}>
            <input id="ship-carrier" type="text" value={carrier} maxLength={80} onChange={(e) => setCarrier(e.target.value)} className={VENDOR_INPUT} />
          </Field>
          <Field id="ship-code" label={t('shipDialog.code')} hint={t('optional')}>
            <input id="ship-code" type="text" value={code} maxLength={120} onChange={(e) => setCode(e.target.value)} className={VENDOR_INPUT} />
          </Field>
          <Field id="ship-url" label={t('shipDialog.url')} hint={t('optional')} error={urlError ?? undefined}>
            <input
              id="ship-url"
              type="url"
              inputMode="url"
              value={url}
              maxLength={2048}
              placeholder="https://"
              onChange={(e) => setUrl(e.target.value)}
              aria-invalid={Boolean(urlError)}
              aria-describedby={urlError ? 'ship-url-error' : undefined}
              className={VENDOR_INPUT}
            />
          </Field>
        </div>
      </ConfirmDialog>
    </>
  );
}
