"use client";
import React, { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  CREATE_PAYOUT_ACCOUNT,
  MY_PAYOUT_ACCOUNTS,
  type CreatePayoutAccountResponse,
  type CreatePayoutAccountInput,
} from '@/services/gql/payments';
import {
  VENDOR_BTN_PRIMARY,
  VENDOR_CARD,
  VENDOR_CARD_PAD,
  VENDOR_INPUT,
  VENDOR_LABEL,
  VENDOR_SECTION_TITLE,
  VendorScreenHeading,
} from '@/components/vendors/shell';
import { BackToPayouts } from '@/components/vendors/payouts/BackToPayouts';

const AddBankAccount = () => {
  const locale = useLocale();
  const router = useRouter();
  const t = useTranslations('vendors.payouts.bank');
  const [currency, setCurrency] = useState('GHS');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [routingCode, setRoutingCode] = useState('');
  const [createPayoutAccount, { loading: saving }] =
    useMutation<CreatePayoutAccountResponse>(CREATE_PAYOUT_ACCOUNT);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountName.trim() || !accountNumber.trim() || !routingCode.trim()) {
      toast.error(t('fillRequired'));
      return;
    }

    const input: CreatePayoutAccountInput = {
      provider: 'STRIPE',
      account_type: 'BANK_ACCOUNT',
      currency,
      account_number: accountNumber.trim(),
      routing_number: routingCode.trim(),
      account_name: accountName.trim(),
    };

    try {
      const result = await createPayoutAccount({
        variables: { input },
        refetchQueries: [{ query: MY_PAYOUT_ACCOUNTS }],
      });

      if (result.error || !result.data?.createPayoutAccount?.success) {
        toast.error(t('saveFailed'));
        return;
      }

      toast.success(t('saved'));
      router.push(`/${locale}/vendors/payouts`);
    } catch {
      toast.error(t('saveFailed'));
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <VendorScreenHeading back={<BackToPayouts />} title={t('title')} subtitle={t('subtitle')} />

      <form onSubmit={handleSave} noValidate className="space-y-6">
        <section className={`${VENDOR_CARD} ${VENDOR_CARD_PAD}`}>
          <h2 className={`${VENDOR_SECTION_TITLE} mb-4`}>{t('details')}</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="bank-currency" className={VENDOR_LABEL}>{t('currency')}</label>
              <select id="bank-currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className={VENDOR_INPUT}>
                <option value="GHS">GHS</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
            <div>
              <label htmlFor="bank-account-name" className={VENDOR_LABEL}>{t('accountName')}</label>
              <input
                id="bank-account-name"
                type="text"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                autoComplete="name"
                required
                className={VENDOR_INPUT}
              />
            </div>
            <div>
              <label htmlFor="bank-account-number" className={VENDOR_LABEL}>{t('accountNumber')}</label>
              <input
                id="bank-account-number"
                type="text"
                inputMode="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                className={VENDOR_INPUT}
              />
            </div>
            <div>
              <label htmlFor="bank-routing" className={VENDOR_LABEL}>{t('routingCode')}</label>
              <input
                id="bank-routing"
                type="text"
                inputMode="text"
                value={routingCode}
                onChange={(e) => setRoutingCode(e.target.value)}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                className={VENDOR_INPUT}
              />
            </div>
          </div>
        </section>

        <button type="submit" disabled={saving} className={`${VENDOR_BTN_PRIMARY} w-full sm:w-auto`}>
          {saving ? t('saving') : t('save')}
        </button>
      </form>
    </div>
  );
};

export default AddBankAccount;
