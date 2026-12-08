'use client';

import { Landmark, Smartphone, Wallet } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ICON_CHIP_CLASS } from '@/components/more/MoreLinkCard';
import { VENDOR_BTN_SECONDARY, VENDOR_CARD } from '@/components/vendors/shell';
import type { PayoutAccountRecord } from '@/services/gql/types/payments';
import { lastFour, maskedAccount } from './maskAccount';

const PILL = 'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium';

interface Props {
  accounts: PayoutAccountRecord[];
  busy: boolean;
  onSetDefault: (accountId: string) => void;
}

/** Payout accounts as rows: provider chip, masked number, currency, status pills. */
export function PayoutAccountsList({ accounts, busy, onSetDefault }: Props) {
  const t = useTranslations('vendors.payouts');

  return (
    <ul className="space-y-3">
      {accounts.map((account) => {
        const Icon =
          account.account_type === 'BANK_ACCOUNT' ? Landmark : account.account_type === 'MOBILE_MONEY' ? Smartphone : Wallet;
        const typeLabel =
          account.account_type === 'BANK_ACCOUNT' || account.account_type === 'MOBILE_MONEY'
            ? t(`accountType.${account.account_type}`)
            : t('accountType.other');
        const masked = maskedAccount(account.account_identifier);
        const tail = lastFour(account.account_identifier);
        return (
          <li key={account.id} className={`${VENDOR_CARD} flex flex-col gap-3 p-4 sm:flex-row sm:items-center`}>
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className={`grid size-11 shrink-0 place-items-center rounded-full ${ICON_CHIP_CLASS}`}>
                <Icon className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-text-primary">
                  {typeLabel} · {account.currency}
                </p>
                <p className="truncate text-sm text-text-secondary">
                  {masked ? (
                    <span aria-label={tail ? t('accountEnding', { last4: tail }) : undefined}>{masked}</span>
                  ) : (
                    account.account_holder_name ?? ''
                  )}
                </p>
                {(account.is_primary || account.is_verified) && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {account.is_primary && (
                      <span className={`${PILL} bg-surface-info text-text-info`}>{t('accountDefault')}</span>
                    )}
                    {account.is_verified && (
                      <span className={`${PILL} bg-surface-success text-text-success`}>{t('accountVerified')}</span>
                    )}
                  </div>
                )}
              </div>
            </div>
            {!account.is_primary && (
              <button
                type="button"
                onClick={() => onSetDefault(account.id)}
                disabled={busy}
                className={`${VENDOR_BTN_SECONDARY} w-full sm:w-auto`}
              >
                {t('setDefault')}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
