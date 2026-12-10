'use client';

import { useState } from 'react';
import { BellPlus, BellOff, CalendarClock } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation } from '@apollo/client/react';
import { toast } from 'sonner';
import { Link } from '@/i18n/navigation';
import { JOIN_PRODUCT_WAITLIST, LEAVE_PRODUCT_WAITLIST } from '@/services/gql/commerce';
import type { JoinWaitlistData, LeaveWaitlistData, ProductPreorder, PreorderTier } from '@/services/gql/types/commerce';
import { useCommerceErrorText } from './errors';
import { longDate, money } from './format';
import { PreorderDialog, balanceDueText, type PreorderDialogProduct } from './PreorderDialog';

const SILENT = { context: { silentErrors: true } } as const;
const BTN_PRIMARY =
  'inline-flex min-h-11 w-full items-center justify-center rounded-full bg-surface-brand px-5 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand focus-visible:ring-offset-2';
const BTN_SECONDARY =
  'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-border-brand bg-surface-default px-5 py-2 text-sm font-semibold text-text-brand hover:bg-surface-brand-subtle disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand focus-visible:ring-offset-2';
const KNOWN_AVAILABILITY = new Set(['NOT_STARTED', 'ENDED', 'SOLD_OUT', 'WAITLIST_ONLY', 'STAGE_CLOSED', 'DISABLED']);

/** True while normal "buy" is refused for this product. */
export const isPreorderStage = (p: ProductPreorder | null | undefined): boolean => p?.stage === 'ANNOUNCED' || p?.stage === 'PRE_ORDER';

/** Available / Coming soon / Pre-order. Text plus a tinted background, never colour alone. */
export function StageBadge({ stage }: { stage: string }) {
  const t = useTranslations('commerceBuyer.preorder');
  const key = stage === 'ANNOUNCED' || stage === 'PRE_ORDER' ? stage : 'LAUNCHED';
  const tone = key === 'ANNOUNCED' ? 'bg-surface-info text-text-info' : key === 'PRE_ORDER' ? 'bg-surface-brand-subtle text-text-brand' : 'bg-surface-success text-text-success';
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`} data-testid="stage-badge">
      {t(`stage.${key}`)}
    </span>
  );
}

/**
 * Everything a buyer needs on a product page before committing: stage, expected date, retail price,
 * the open tier offers with deposit and balance, accepted methods, refund and cancellation terms,
 * the waitlist and the pre-order actions.
 */
export function PreorderPanel({
  product,
  preorder,
  onChanged,
}: {
  product: PreorderDialogProduct;
  preorder: ProductPreorder;
  onChanged: () => void;
}) {
  const t = useTranslations('commerceBuyer.preorder');
  const tm = useTranslations('commerceBuyer.methods');
  const locale = useLocale();
  const errorText = useCommerceErrorText();
  const [join, { loading: joining }] = useMutation<JoinWaitlistData>(JOIN_PRODUCT_WAITLIST, SILENT);
  const [leave, { loading: leaving }] = useMutation<LeaveWaitlistData>(LEAVE_PRODUCT_WAITLIST, SILENT);
  const [dialog, setDialog] = useState<{ tier: 'EARLY_ACCESS' | 'DEPOSIT' } | null>(null);

  const stage = preorder.stage;
  const live = stage === 'ANNOUNCED' || stage === 'PRE_ORDER';
  const expected = longDate(preorder.expected_release_at, locale);
  const retail = money(preorder.retail_price_minor, preorder.currency, locale);
  const due = balanceDueText(preorder, locale, (k, v) => t(k, v));
  const methods = preorder.payment_methods.filter((m) => m !== 'PLATFORM');
  const busy = joining || leaving;

  const toggleWaitlist = async () => {
    const joiningNow = !preorder.viewer_on_waitlist;
    try {
      const { data, error } = joiningNow
        ? await join({ variables: { product_id: product.id } })
        : await leave({ variables: { product_id: product.id } });
      const reply = joiningNow ? (data as JoinWaitlistData | null | undefined)?.joinProductWaitlist : (data as LeaveWaitlistData | null | undefined)?.leaveProductWaitlist;
      if (error || !reply?.success) {
        toast.error(errorText(error, 'waitlist'));
        return;
      }
      toast.success(joiningNow ? t('waitlistJoined') : t('waitlistLeft'));
      onChanged();
    } catch (e) {
      toast.error(errorText(e, 'waitlist'));
    }
  };

  const tierCard = (kind: 'EARLY_ACCESS' | 'DEPOSIT', tier: PreorderTier) => {
    if (!tier.enabled) return null;
    const price = money(tier.price_minor, preorder.currency, locale);
    const open = stage === 'PRE_ORDER' && tier.availability === 'OPEN' && !preorder.viewer_preorder_id;
    const deposit = Math.min(tier.price_minor, preorder.deposit_per_unit_minor);
    const reason =
      tier.availability === 'OPEN'
        ? null
        : KNOWN_AVAILABILITY.has(tier.availability)
          ? t(`availability.${tier.availability}`)
          : t('availability.DISABLED');
    return (
      <li key={kind} className="rounded-xl bg-surface-subtle p-3" data-testid={`tier-${kind}`}>
        <p className="text-sm font-semibold text-text-primary">{kind === 'EARLY_ACCESS' ? t('earlyAccess') : t('deposit')}</p>
        <p className="mt-0.5 text-xl font-bold text-text-primary">{price}</p>
        <p className="mt-1 text-sm text-text-secondary">
          {kind === 'EARLY_ACCESS'
            ? t('earlyAccessLine', { price })
            : t('depositLine', { deposit: money(deposit, preorder.currency, locale), balance: money(Math.max(0, tier.price_minor - deposit), preorder.currency, locale) })}
        </p>
        <p className="text-xs text-text-secondary">{t('balanceDue', { when: due })}</p>
        {kind === 'EARLY_ACCESS' && preorder.early_access_waitlist_only && <p className="mt-1 text-xs text-text-secondary">{t('waitlistOnlyNote')}</p>}
        {tier.units_left != null && tier.availability === 'OPEN' && (
          <p className="mt-1 inline-block rounded-md bg-surface-info px-2 py-0.5 text-xs font-medium text-text-info">{t('unitsLeft', { count: tier.units_left })}</p>
        )}
        {reason && <p className="mt-1 text-xs font-medium text-text-warning">{reason}</p>}
        {open && (
          <button
            type="button"
            className={`${BTN_PRIMARY} mt-3`}
            onClick={() => setDialog({ tier: kind })}
            data-testid={`preorder-open-${kind}`}
          >
            {kind === 'EARLY_ACCESS' ? t('actionEarly') : t('actionDeposit')}
          </button>
        )}
      </li>
    );
  };

  return (
    <section aria-labelledby="mp-preorder-title" className="space-y-4" data-testid="preorder-panel">
      <div>
        <h2 id="mp-preorder-title" className="sr-only">
          {t('heading')}
        </h2>
        <StageBadge stage={stage} />
        {expected && (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-text-primary">
            <CalendarClock className="size-4 text-text-secondary" aria-hidden />
            {t('expected', { date: expected })}
          </p>
        )}
        <p className="mt-1 text-sm text-text-secondary">{t('retail', { price: retail })}</p>
      </div>

      {live && (
        <ul className="space-y-3">
          {tierCard('EARLY_ACCESS', preorder.early_access)}
          {tierCard('DEPOSIT', preorder.deposit)}
        </ul>
      )}

      {preorder.viewer_preorder_id && live && (
        <p className="rounded-xl bg-surface-success p-3 text-sm text-text-primary">
          {t('alreadyPlaced')}{' '}
          <Link href="/orders" className="font-semibold underline">
            {t('viewOrders')}
          </Link>
        </p>
      )}

      {live && (
        <div className="space-y-1 text-sm text-text-primary">
          <p className="font-semibold">{t('termsTitle')}</p>
          <p>{preorder.deposit_refundable ? t('depositRefundable') : t('depositNonRefundable')}</p>
          {preorder.cancellation_terms && <p className="whitespace-pre-wrap break-words text-text-secondary">{preorder.cancellation_terms}</p>}
        </div>
      )}

      {live && methods.length > 0 && (
        <div className="text-sm">
          <p className="font-semibold text-text-primary">{t('acceptedMethods')}</p>
          <p className="text-text-secondary">{methods.map((m) => tm(m)).join(' · ')}</p>
        </div>
      )}

      {live && (
        <button type="button" onClick={() => void toggleWaitlist()} disabled={busy} className={BTN_SECONDARY} data-testid="waitlist-toggle">
          {preorder.viewer_on_waitlist ? <BellOff className="size-4" aria-hidden /> : <BellPlus className="size-4" aria-hidden />}
          {preorder.viewer_on_waitlist ? t('leaveWaitlist') : t('joinWaitlist')}
        </button>
      )}
      {live && preorder.viewer_on_waitlist && <p className="text-xs text-text-secondary">{t('waitlistNote')}</p>}

      {dialog && (
        <PreorderDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          product={product}
          preorder={preorder}
          initialTier={dialog.tier}
          onPlaced={onChanged}
        />
      )}
    </section>
  );
}
