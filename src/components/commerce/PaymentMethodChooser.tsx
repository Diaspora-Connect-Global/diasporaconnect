'use client';

import { useQuery } from '@apollo/client/react';
import { Banknote, CreditCard, HandCoins, Link2, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { VENDOR_PAYMENT_OPTIONS } from '@/services/gql/commerce';
import type { CommercePaymentMethod, VendorPaymentOptions, VendorPaymentOptionsData } from '@/services/gql/types/commerce';

const ICON: Record<CommercePaymentMethod, LucideIcon> = {
  PLATFORM: CreditCard,
  PAYMENT_LINK: Link2,
  PAY_ON_DELIVERY: Banknote,
  ARRANGE_WITH_VENDOR: HandCoins,
};
const KNOWN = new Set<string>(['PLATFORM', 'PAYMENT_LINK', 'PAY_ON_DELIVERY', 'ARRANGE_WITH_VENDOR']);

/** What the buyer may choose for one vendor. A failed look-up leaves `options` null: DiaspoPlug checkout only. */
export function useVendorPaymentOptions(vendorId: string | null): VendorPaymentOptions | null {
  const { data } = useQuery<VendorPaymentOptionsData>(VENDOR_PAYMENT_OPTIONS, {
    variables: { vendor_id: vendorId ?? '' },
    skip: !vendorId,
    fetchPolicy: 'cache-and-network',
    context: { silentErrors: true },
  });
  return data?.vendorPaymentOptions ?? null;
}

/** The methods the screen can act on, PLATFORM first; unknown values from a newer API are dropped. */
export function acceptedMethods(options: VendorPaymentOptions | null): CommercePaymentMethod[] {
  const list = (options?.methods ?? ['PLATFORM']).filter((m): m is CommercePaymentMethod => KNOWN.has(m));
  return list.length > 0 ? list : ['PLATFORM'];
}

export function PaymentMethodChooser({
  methods,
  value,
  onChange,
}: {
  methods: CommercePaymentMethod[];
  value: CommercePaymentMethod;
  onChange: (m: CommercePaymentMethod) => void;
}) {
  const t = useTranslations('commerceBuyer.methods');
  return (
    <fieldset className="space-y-2" data-testid="payment-method-chooser">
      <legend className="mb-2 font-semibold text-text-primary">{t('legend')}</legend>
      {methods.map((m) => {
        const Icon = ICON[m];
        const active = value === m;
        return (
          <label
            key={m}
            className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border-2 p-3 transition-colors ${active ? 'border-border-brand bg-surface-brand/5' : 'border-border-subtle bg-surface-subtle hover:bg-surface-hover'}`}
          >
            <input type="radio" name="commerce-method" checked={active} onChange={() => onChange(m)} className="mt-1 size-4 accent-[#186682]" />
            <span className={`grid size-9 shrink-0 place-items-center rounded-full ${active ? 'bg-surface-brand text-text-white' : 'bg-surface-default text-text-primary'}`}>
              <Icon className="size-4" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-text-primary">{t(m)}</span>
              <span className="block text-xs text-text-secondary">{t(`${m}Hint`)}</span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
