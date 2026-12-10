'use client';

import { useId, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslations } from 'next-intl';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Field } from '@/components/vendors/catalog';
import { VENDOR_BTN_PRIMARY, VENDOR_BTN_SECONDARY, VENDOR_INPUT } from '@/components/vendors/shell';
import { ADD_MARKETPLACE_PAYMENT_LINK, REMOVE_MARKETPLACE_PAYMENT_LINK } from '@/services/gql/commerceVendor';
import type {
  AddMarketplacePaymentLinkResponse,
  MarketplacePaymentLink,
  PaymentLinkKind,
  PaymentLinkPurpose,
  RemoveMarketplacePaymentLinkResponse,
} from '@/services/gql/types/commerceVendor';

import { ExternalLink } from './ExternalLink';
import { refusalFromThrown, refusalOf } from './outcome';
import { PAYMENT_LINK_MAX_COUNT, PAYMENT_LINK_MAX_LABEL, PAYMENT_LINK_MAX_URL, checkPaymentUrl } from './paymentLink';
import { useCommerceError } from './useCommerceError';

interface Props {
  scope: 'STORE' | 'PRODUCT' | 'ORDER';
  productId?: string;
  orderId?: string;
  links: MarketplacePaymentLink[];
  /** Called after a link was added or removed, so the parent refetches. */
  onChanged: () => void;
  /** Most links allowed at this scope (the server enforces 10). */
  max?: number;
}

const PURPOSES: PaymentLinkPurpose[] = ['ANY', 'FULL', 'DEPOSIT', 'BALANCE'];
const KINDS: PaymentLinkKind[] = ['PAYMENT', 'INVOICE'];

/** List + add form for payment/invoice links at one scope (store, product or order). */
export function PaymentLinksEditor({ scope, productId, orderId, links, onChanged, max = PAYMENT_LINK_MAX_COUNT }: Props) {
  const t = useTranslations('vendors.payments.links');
  const commerceError = useCommerceError();
  const uid = useId();
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [kind, setKind] = useState<PaymentLinkKind>('PAYMENT');
  const [purpose, setPurpose] = useState<PaymentLinkPurpose>('ANY');
  const [errors, setErrors] = useState<{ label?: string; url?: string }>({});
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [addLink, { loading: adding }] = useMutation<AddMarketplacePaymentLinkResponse>(ADD_MARKETPLACE_PAYMENT_LINK);
  const [removeLink] = useMutation<RemoveMarketplacePaymentLinkResponse>(REMOVE_MARKETPLACE_PAYMENT_LINK);

  const full = links.length >= max;

  const validate = (): boolean => {
    const next: { label?: string; url?: string } = {};
    const l = label.trim();
    if (!l) next.label = t('labelRequired');
    else if (l.length > PAYMENT_LINK_MAX_LABEL) next.label = t('labelTooLong', { max: PAYMENT_LINK_MAX_LABEL });
    const problem = checkPaymentUrl(url);
    if (problem) next.url = t(`urlProblem.${problem}`, { max: PAYMENT_LINK_MAX_URL });
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleAdd = async () => {
    if (adding || !validate()) return;
    try {
      const result = await addLink({
        variables: {
          input: {
            scope,
            ...(scope === 'PRODUCT' ? { product_id: productId } : {}),
            ...(scope === 'ORDER' ? { order_id: orderId } : {}),
            kind,
            purpose,
            label: label.trim(),
            url: url.trim(),
          },
        },
      });
      const refusal = refusalOf(result, (d) => d.addMarketplacePaymentLink);
      if (refusal) {
        toast.error(commerceError(refusal, t('addFailed')));
        return;
      }
      toast.success(t('added'));
      setLabel('');
      setUrl('');
      setErrors({});
      onChanged();
    } catch (err) {
      toast.error(commerceError(refusalFromThrown(err), t('addFailed')));
    }
  };

  const handleRemove = async (id: string) => {
    if (removingId) return;
    setRemovingId(id);
    try {
      const result = await removeLink({ variables: { link_id: id } });
      const refusal = refusalOf(result, (d) => d.removeMarketplacePaymentLink);
      if (refusal) {
        toast.error(commerceError(refusal, t('removeFailed')));
        return;
      }
      toast.success(t('removed'));
      onChanged();
    } catch (err) {
      toast.error(commerceError(refusalFromThrown(err), t('removeFailed')));
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {links.length === 0 ? (
        <p className="text-sm text-text-secondary">{t('empty')}</p>
      ) : (
        <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
          {links.map((link) => (
            <li key={link.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <ExternalLink url={link.url} host={link.host}>
                  {link.label}
                </ExternalLink>
                <p className="text-xs text-text-secondary">
                  {t(`kind.${link.kind === 'INVOICE' ? 'INVOICE' : 'PAYMENT'}`)} · {t(`purpose.${PURPOSES.includes(link.purpose as PaymentLinkPurpose) ? link.purpose : 'ANY'}`)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRemove(link.id)}
                disabled={removingId !== null}
                aria-label={t('removeLabel', { label: link.label })}
                className="grid size-11 shrink-0 place-items-center rounded-full text-text-danger hover:bg-surface-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand disabled:opacity-60"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {full ? (
        <p role="status" className="text-sm text-text-secondary">
          {t('limitReached', { max })}
        </p>
      ) : (
        <div className="space-y-3 rounded-xl bg-surface-subtle p-3 sm:p-4">
          <p className="text-sm font-medium text-text-primary">{t('addTitle')}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field id={`${uid}-label`} label={t('label')} error={errors.label}>
              <input
                id={`${uid}-label`}
                type="text"
                value={label}
                maxLength={PAYMENT_LINK_MAX_LABEL}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={t('labelPlaceholder')}
                aria-invalid={Boolean(errors.label)}
                aria-describedby={errors.label ? `${uid}-label-error` : undefined}
                className={VENDOR_INPUT}
              />
            </Field>
            <Field id={`${uid}-url`} label={t('url')} error={errors.url} hint={t('urlHint')}>
              <input
                id={`${uid}-url`}
                type="url"
                inputMode="url"
                value={url}
                maxLength={PAYMENT_LINK_MAX_URL}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://"
                aria-invalid={Boolean(errors.url)}
                aria-describedby={errors.url ? `${uid}-url-error` : undefined}
                className={VENDOR_INPUT}
              />
            </Field>
            <Field id={`${uid}-kind`} label={t('kindLabel')}>
              <select id={`${uid}-kind`} value={kind} onChange={(e) => setKind(e.target.value as PaymentLinkKind)} className={VENDOR_INPUT}>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`kind.${k}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field id={`${uid}-purpose`} label={t('purposeLabel')}>
              <select id={`${uid}-purpose`} value={purpose} onChange={(e) => setPurpose(e.target.value as PaymentLinkPurpose)} className={VENDOR_INPUT}>
                {PURPOSES.map((p) => (
                  <option key={p} value={p}>
                    {t(`purpose.${p}`)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="flex justify-end">
            <button type="button" onClick={() => void handleAdd()} disabled={adding} className={scope === 'STORE' ? VENDOR_BTN_PRIMARY : VENDOR_BTN_SECONDARY}>
              {adding ? t('adding') : t('add')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
