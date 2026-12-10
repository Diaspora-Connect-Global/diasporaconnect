'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQuery } from '@apollo/client/react';
import { Link } from '@/i18n/navigation';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CREATE_PRE_ORDER, VENDOR_PAYMENT_OPTIONS } from '@/services/gql/commerce';
import type {
  CreatePreOrderData,
  CreatePreOrderInput,
  CommerceOrder,
  OffPlatformMethod,
  ProductPreorder,
  VendorPaymentOptionsData,
} from '@/services/gql/types/commerce';
import { isShippingComplete } from '@/lib/marketplaceCheckout';
import type { ShippingAddress } from '@/app/[locale]/(protected)/(main)/marketplace/_components/types';
import { ExternalPaymentLink } from './ExternalPaymentLink';
import { OffPlatformNotice } from './OffPlatformNotice';
import { ShippingAddressFields } from './ShippingAddressFields';
import { useCommerceErrorText } from './errors';
import { longDate, money, newIdempotencyKey } from './format';
import { useVendorName } from './useVendorName';

const SILENT = { context: { silentErrors: true } } as const;
const OFF_PLATFORM: OffPlatformMethod[] = ['PAYMENT_LINK', 'ARRANGE_WITH_VENDOR', 'PAY_ON_DELIVERY'];
const FIELD =
  'w-full min-h-11 rounded-lg border border-border-subtle bg-surface-default px-3 py-2 text-base text-text-primary focus:outline-none focus:ring-2 focus:ring-border-brand md:text-sm';
const BTN_PRIMARY =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-surface-brand px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand focus-visible:ring-offset-2';
const BTN_SECONDARY =
  'inline-flex min-h-11 items-center justify-center rounded-full border border-border-subtle bg-surface-default px-5 text-sm font-semibold text-text-primary hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand';

export type PreorderDialogProduct = { id: string; name: string; vendorId: string; ships: boolean };
type Tier = 'EARLY_ACCESS' | 'DEPOSIT';

/** "pay X by Y" / "N days after launch": when the balance falls due. */
export function balanceDueText(
  preorder: Pick<ProductPreorder, 'balance_due_mode' | 'balance_due_at' | 'balance_due_days'>,
  locale: string,
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  const fixed = longDate(preorder.balance_due_at, locale);
  if (fixed) return fixed;
  if (preorder.balance_due_mode === 'DAYS_AFTER_LAUNCH') return t('daysAfterLaunch', { days: preorder.balance_due_days ?? 7 });
  return t('afterLaunch');
}

export function PreorderDialog({
  open,
  onOpenChange,
  product,
  preorder,
  initialTier,
  onPlaced,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: PreorderDialogProduct;
  preorder: ProductPreorder;
  initialTier: Tier;
  onPlaced: () => void;
}) {
  // Body mounts only while open, so each opening gets its own idempotency key and a clean form.
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto p-4 sm:p-6">
        {open && <Body product={product} preorder={preorder} initialTier={initialTier} onPlaced={onPlaced} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function Body({
  product,
  preorder,
  initialTier,
  onPlaced,
  onClose,
}: {
  product: PreorderDialogProduct;
  preorder: ProductPreorder;
  initialTier: Tier;
  onPlaced: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('commerceBuyer.preorderDialog');
  const tt = useTranslations('commerceBuyer.preorder');
  const tm = useTranslations('commerceBuyer.methods');
  const locale = useLocale();
  const errorText = useCommerceErrorText();
  const vendorName = useVendorName(product.vendorId);
  const [key] = useState(() => newIdempotencyKey());
  const [create, { loading }] = useMutation<CreatePreOrderData>(CREATE_PRE_ORDER, SILENT);
  const { data: optionsData } = useQuery<VendorPaymentOptionsData>(VENDOR_PAYMENT_OPTIONS, {
    variables: { vendor_id: product.vendorId },
    fetchPolicy: 'cache-first',
    ...SILENT,
  });

  const openTiers = ([
    ['EARLY_ACCESS', preorder.early_access],
    ['DEPOSIT', preorder.deposit],
  ] as const).filter(([, tier]) => tier.enabled && tier.availability === 'OPEN');

  const [tier, setTier] = useState<Tier>(openTiers.some(([k]) => k === initialTier) ? initialTier : (openTiers[0]?.[0] ?? initialTier));
  const [quantity, setQuantity] = useState(1);
  const [chosenMethod, setChosenMethod] = useState<OffPlatformMethod | null>(null);
  const [address, setAddress] = useState<ShippingAddress>({ name: '', address: '', city: '', country: '', phoneNumber: '' });
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<CommerceOrder | null>(null);

  const tierData = tier === 'EARLY_ACCESS' ? preorder.early_access : preorder.deposit;
  const methods = useMemo(
    () =>
      OFF_PLATFORM.filter((m) => preorder.payment_methods.includes(m)).filter((m) => m !== 'PAY_ON_DELIVERY' || tier === 'EARLY_ACCESS'),
    [preorder.payment_methods, tier],
  );
  const method = chosenMethod && methods.includes(chosenMethod) ? chosenMethod : (methods[0] ?? null);
  const maxQty = Math.max(1, Math.min(10, tierData.units_left ?? 10));
  const qty = Math.min(quantity, maxQty);

  const totalMinor = tierData.price_minor * qty;
  const nowMinor = tier === 'DEPOSIT' ? Math.min(totalMinor, preorder.deposit_per_unit_minor * qty) : 0;
  const laterMinor = Math.max(0, totalMinor - nowMinor);
  const due = balanceDueText(preorder, locale, (k, v) => tt(k, v));
  const addressMissing = product.ships && !isShippingComplete(address);
  const canSubmit = !loading && !!method && tierData.availability === 'OPEN' && !addressMissing;

  const submit = async () => {
    if (!canSubmit || !method) return;
    setError(null);
    const input: CreatePreOrderInput = {
      product_id: product.id,
      quantity: qty,
      tier,
      payment_method: method,
      notes: notes.trim() || undefined,
      idempotency_key: key,
      shipping_details: product.ships
        ? {
            recipient_name: address.name.trim(),
            street: address.address.trim(),
            city: address.city.trim(),
            country: address.country,
            phone: address.phoneNumber.trim(),
          }
        : undefined,
    };
    try {
      // A refused mutation RESOLVES under errorPolicy 'all': read `error` and `success`, never assume.
      const { data, error: err } = await create({ variables: { input } });
      const reply = data?.createPreOrder;
      if (err || !reply?.success || !reply.order) {
        setError(errorText(err, 'order'));
        return;
      }
      setPlaced(reply.order);
      onPlaced();
    } catch (e) {
      setError(errorText(e, 'order'));
    }
  };

  if (placed) {
    const options = optionsData?.vendorPaymentOptions;
    const links = [...(placed.payment_links ?? []), ...preorder.product_links, ...(options?.store_links ?? [])];
    const seen = new Set<string>();
    const unique = links.filter((l) => (seen.has(l.url) ? false : (seen.add(l.url), true)));
    const instructions = placed.payment_instructions ?? options?.instructions;
    const podNote = placed.pay_on_delivery_note ?? options?.pay_on_delivery_note;
    const pm = placed.payment_method;
    return (
      <div data-testid="preorder-success">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <CheckCircle2 className="size-5 text-text-success" aria-hidden />
            {t('placedTitle')}
          </DialogTitle>
          <DialogDescription>{placed.order_number ? t('placedBody', { number: placed.order_number }) : t('placedBodyNoNumber')}</DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-3 text-sm text-text-primary">
          <h3 className="font-semibold">{t('howToPay')}</h3>
          {pm === 'PAY_ON_DELIVERY' && <p className="whitespace-pre-wrap break-words">{podNote || t('payOnDeliveryDefault')}</p>}
          {pm !== 'PAY_ON_DELIVERY' && instructions && <p className="whitespace-pre-wrap break-words">{instructions}</p>}
          {pm !== 'PAY_ON_DELIVERY' && !instructions && unique.length === 0 && <p>{t('contactSeller')}</p>}
          {pm !== 'PAY_ON_DELIVERY' && unique.length > 0 && (
            <ul className="space-y-2">
              {unique.map((l) => (
                <li key={l.id}>
                  <ExternalPaymentLink link={l} />
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/orders" className={BTN_PRIMARY}>
            {t('viewOrders')}
          </Link>
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>
            {t('close')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="space-y-5"
      noValidate
    >
      <DialogHeader>
        <DialogTitle className="text-lg">{t('title')}</DialogTitle>
        <DialogDescription className="break-words">{product.name}</DialogDescription>
      </DialogHeader>

      {openTiers.length === 0 ? (
        <p role="alert" className="rounded-xl bg-surface-subtle p-3 text-sm text-text-primary">
          {t('noOpenTier')}
        </p>
      ) : (
        <>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-semibold text-text-primary">{t('tier')}</legend>
            {openTiers.map(([k, d]) => (
              <label
                key={k}
                className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm ${tier === k ? 'border-border-brand bg-surface-brand-subtle' : 'border-border-subtle bg-surface-default'}`}
              >
                <input type="radio" name="tier" checked={tier === k} onChange={() => setTier(k)} className="mt-1 size-4 accent-[#186682]" />
                <span className="min-w-0">
                  <span className="block font-semibold text-text-primary">{k === 'EARLY_ACCESS' ? tt('earlyAccess') : tt('deposit')}</span>
                  <span className="block text-text-secondary">
                    {k === 'EARLY_ACCESS'
                      ? tt('earlyAccessLine', { price: money(d.price_minor, preorder.currency, locale) })
                      : tt('depositLine', {
                          deposit: money(Math.min(d.price_minor, preorder.deposit_per_unit_minor), preorder.currency, locale),
                          balance: money(Math.max(0, d.price_minor - preorder.deposit_per_unit_minor), preorder.currency, locale),
                        })}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>

          <div>
            <label htmlFor="preorder-qty" className="mb-1 block text-sm font-semibold text-text-primary">
              {t('quantity')}
            </label>
            <input
              id="preorder-qty"
              type="number"
              inputMode="numeric"
              min={1}
              max={maxQty}
              value={qty}
              onChange={(e) => setQuantity(Math.min(maxQty, Math.max(1, Math.floor(Number(e.target.value) || 1))))}
              className={`${FIELD} sm:w-32`}
            />
            <p className="mt-1 text-xs text-text-secondary">{t('quantityHint', { max: maxQty })}</p>
          </div>

          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-semibold text-text-primary">{t('method')}</legend>
            {methods.length === 0 && <p className="text-sm text-text-secondary">{t('noMethods')}</p>}
            {methods.map((m) => (
              <label
                key={m}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${method === m ? 'border-border-brand bg-surface-brand-subtle' : 'border-border-subtle bg-surface-default'}`}
              >
                <input type="radio" name="method" checked={method === m} onChange={() => setChosenMethod(m)} className="size-4 accent-[#186682]" />
                <span className="font-medium text-text-primary">{tm(m)}</span>
              </label>
            ))}
            {tier === 'DEPOSIT' && <p className="text-xs text-text-secondary">{t('podEarlyOnly')}</p>}
          </fieldset>

          {product.ships && <ShippingAddressFields value={address} onChange={setAddress} />}

          <div>
            <label htmlFor="preorder-notes" className="mb-1 block text-sm font-semibold text-text-primary">
              {t('notes')}
            </label>
            <textarea id="preorder-notes" value={notes} onChange={(e) => setNotes(e.target.value.slice(0, 1000))} rows={2} className={FIELD} />
          </div>

          <dl className="space-y-1 rounded-xl bg-surface-subtle p-3 text-sm" data-testid="preorder-summary">
            <div className="flex justify-between gap-3">
              <dt className="text-text-secondary">{t('total')}</dt>
              <dd className="font-semibold text-text-primary">{money(totalMinor, preorder.currency, locale)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-text-secondary">{t('dueNow')}</dt>
              <dd className="font-semibold text-text-primary">{money(nowMinor, preorder.currency, locale)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-text-secondary">{t('dueLater', { when: due })}</dt>
              <dd className="font-semibold text-text-primary">{money(laterMinor, preorder.currency, locale)}</dd>
            </div>
          </dl>

          <div className="space-y-1 text-sm text-text-primary">
            <p className="font-semibold">{tt('termsTitle')}</p>
            <p>{preorder.deposit_refundable ? tt('depositRefundable') : tt('depositNonRefundable')}</p>
            {preorder.cancellation_terms && <p className="whitespace-pre-wrap break-words text-text-secondary">{preorder.cancellation_terms}</p>}
          </div>

          <OffPlatformNotice vendorName={vendorName} />
        </>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-surface-danger p-3 text-sm text-text-danger" data-testid="preorder-error">
          {error}
        </p>
      )}
      {addressMissing && openTiers.length > 0 && <p className="text-xs text-text-secondary">{t('addressHint')}</p>}

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} className={BTN_SECONDARY}>
          {t('cancel')}
        </button>
        <button type="submit" disabled={!canSubmit} className={BTN_PRIMARY} data-testid="preorder-submit">
          {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {loading ? t('placing') : t('place')}
        </button>
      </div>
    </form>
  );
}
