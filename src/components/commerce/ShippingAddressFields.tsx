'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { CountrySelect } from '@/components/custom/input';
import type { ShippingAddress } from '@/app/[locale]/(protected)/(main)/marketplace/_components/types';

const INPUT =
  'w-full min-h-11 rounded-lg border border-border-subtle bg-surface-default px-3 py-2 text-base text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-border-brand md:text-sm';

/** The delivery address form, labelled, for dialogs outside the cart checkout. Same fields as Checkout. */
export function ShippingAddressFields({ value, onChange }: { value: ShippingAddress; onChange: (next: ShippingAddress) => void }) {
  const t = useTranslations('marketplace');
  const tc = useTranslations('commerceBuyer.address');
  const uid = useId();
  const set = (patch: Partial<ShippingAddress>) => onChange({ ...value, ...patch });
  const field = (key: keyof ShippingAddress, label: string, type = 'text', autoComplete?: string) => (
    <div>
      <label htmlFor={`${uid}-${key}`} className="mb-1 block text-sm font-medium text-text-primary">
        {label}
      </label>
      <input
        id={`${uid}-${key}`}
        type={type}
        autoComplete={autoComplete}
        value={value[key]}
        onChange={(e) => set({ [key]: e.target.value })}
        className={INPUT}
        required
      />
    </div>
  );
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-sm font-semibold text-text-primary">{t('shippingAddress')}</legend>
      {field('name', t('namePlaceholder'), 'text', 'name')}
      {field('address', t('addressPlaceholder'), 'text', 'street-address')}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {field('city', t('cityPlaceholder'), 'text', 'address-level2')}
        <CountrySelect label={tc('country')} value={value.country} onChange={(country) => set({ country })} id={`${uid}-country`} required />
      </div>
      {field('phoneNumber', t('phoneNumberPlaceholder'), 'tel', 'tel')}
    </fieldset>
  );
}
