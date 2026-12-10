'use client';

import { useTranslations } from 'next-intl';
import type { MarketplacePaymentLink, OffPlatformMethod } from '@/services/gql/types/commerce';
import { ExternalPaymentLink } from './ExternalPaymentLink';

export interface OffPlatformPlaced {
  method: OffPlatformMethod;
  orderNumbers: string[];
  instructions?: string | null;
  payOnDeliveryNote?: string | null;
  links: MarketplacePaymentLink[];
}

/** After an off-platform order: how to pay the seller (instructions, pay-on-delivery note, store links). */
export function HowToPay({ placed }: { placed: OffPlatformPlaced }) {
  const t = useTranslations('commerceBuyer.howToPay');
  const isPod = placed.method === 'PAY_ON_DELIVERY';
  const hasLinks = !isPod && placed.links.length > 0;
  return (
    <section className="mb-8 rounded-xl bg-surface-subtle p-4 text-left text-sm text-text-primary" data-testid="how-to-pay">
      <h2 className="font-semibold">{t('title')}</h2>
      {placed.orderNumbers.length > 0 && <p className="mt-1 text-text-secondary">{t('orderNumbers', { numbers: placed.orderNumbers.join(', ') })}</p>}
      <p className="mt-2 text-text-secondary">{t('notHeld')}</p>
      {isPod && <p className="mt-3 whitespace-pre-wrap break-words">{placed.payOnDeliveryNote?.trim() || t('payOnDeliveryDefault')}</p>}
      {!isPod && placed.instructions?.trim() && <p className="mt-3 whitespace-pre-wrap break-words">{placed.instructions}</p>}
      {!isPod && !placed.instructions?.trim() && !hasLinks && <p className="mt-3">{t('contactSeller')}</p>}
      {hasLinks && (
        <ul className="mt-3 space-y-2">
          {placed.links.map((l) => (
            <li key={l.id}>
              <ExternalPaymentLink link={l} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
