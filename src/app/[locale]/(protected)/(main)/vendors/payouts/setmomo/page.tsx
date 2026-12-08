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

const AddMobileAccount = () => {
  const locale = useLocale();
  const router = useRouter();
  const t = useTranslations('vendors.payouts.momo');
  const tCommon = useTranslations('common');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [countryCode, setCountryCode] = useState('+233');
  const [createPayoutAccount, { loading: saving }] =
    useMutation<CreatePayoutAccountResponse>(CREATE_PAYOUT_ACCOUNT);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const sanitized = phoneNumber.replace(/\s+/g, '');
    if (!/^\d{6,12}$/.test(sanitized) || !accountName.trim()) {
      toast.error(t('fillRequired'));
      return;
    }

    const input: CreatePayoutAccountInput = {
      provider: 'HUBTEL',
      account_type: 'MOBILE_MONEY',
      currency: 'GHS',
      account_number: sanitized,
      // National format has a leading 0 (024 ...); the international number has none.
      mobile_number: `${countryCode}${sanitized.replace(/^0+/, '')}`,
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
      <VendorScreenHeading back={<BackToPayouts />} title={t('addMobileAccount')} subtitle={t('subtitle')} />

      <form onSubmit={handleSave} noValidate className="space-y-6">
        <section className={`${VENDOR_CARD} ${VENDOR_CARD_PAD}`}>
          <h2 className={`${VENDOR_SECTION_TITLE} mb-4`}>{t('mobileMoneyDetails')}</h2>
          <div className="space-y-4">
            <div>
              <label htmlFor="momo-phone" className={VENDOR_LABEL}>{t('phoneNumber')}</label>
              <div className="flex gap-3">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className={`${VENDOR_INPUT} w-28 shrink-0`}
                  aria-label={tCommon('countryCode')}
                >
                  <option value="+233">+233</option>
                  <option value="+234">+234</option>
                  <option value="+254">+254</option>
                </select>
                <input
                  id="momo-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder={t('phonePlaceholder')}
                  required
                  className={`${VENDOR_INPUT} min-w-0 flex-1`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="momo-name" className={VENDOR_LABEL}>{t('accountName')}</label>
              <input
                id="momo-name"
                type="text"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder={t('accountNamePlaceholder')}
                autoComplete="name"
                required
                className={VENDOR_INPUT}
              />
            </div>
          </div>
        </section>

        <button type="submit" disabled={saving} className={`${VENDOR_BTN_PRIMARY} w-full sm:w-auto`}>
          {saving ? t('saving') : t('savePayoutMethod')}
        </button>
      </form>
    </div>
  );
};

export default AddMobileAccount;
