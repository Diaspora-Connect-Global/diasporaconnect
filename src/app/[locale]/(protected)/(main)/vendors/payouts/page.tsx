"use client";
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Landmark, ShieldCheck, Smartphone, Wallet } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@apollo/client/react';
import { toast } from 'sonner';
import {
  GET_MY_VENDOR,
  GET_VENDOR_DASHBOARD,
  GET_VENDOR_ELIGIBILITY,
  LIST_VENDOR_ORDERS,
  REQUEST_PAYOUT,
} from '@/services/gql/vendor';
import {
  MY_PAYOUT_ACCOUNTS,
  SET_PRIMARY_PAYOUT_ACCOUNT,
  MY_PAYMENT_INTENTS,
} from '@/services/gql/payments';
import type {
  GetMyVendorResponse,
  GetVendorDashboardResponse,
  GetVendorEligibilityResponse,
  ListVendorOrdersResponse,
} from '@/services/gql/types/vendor';
import type {
  MyPayoutAccountsResponse,
  SetPrimaryPayoutAccountResponse,
  MyPaymentIntentsResponse,
} from '@/services/gql/types/payments';
import { handleVendorError } from '@/lib/vendor-error-mapper';
import { formatMinorExact } from '@/lib/compensation';
import VendorKycRequiredModal from '@/components/vendors/VendorKycRequiredModal';
import PageLoader from '@/components/custom/PageLoader';
import { ICON_CHIP_CLASS } from '@/components/more/MoreLinkCard';
import {
  VENDOR_BTN_PRIMARY,
  VENDOR_CARD,
  VENDOR_CARD_PAD,
  VENDOR_INPUT,
  VENDOR_LABEL,
  VENDOR_LINK,
  VENDOR_SECTION_TITLE,
  VendorScreenHeading,
} from '@/components/vendors/shell';
import { PayoutAccountsList } from '@/components/vendors/payouts/PayoutAccountsList';
import { PayoutHistory, type HistoryRow } from '@/components/vendors/payouts/PayoutHistory';
import { majorToMinor } from '@/components/vendors/payouts/maskAccount';
import { useVendorEarnings } from '@/components/vendors/useVendorEarnings';
import { useAmountsInDisplayCurrency } from '@/hooks/useAmountsInDisplayCurrency';
import { useDisplayCurrency } from '@/hooks/useDisplayCurrency';
import { OPPORTUNITY_CURRENCIES } from '@/lib/opportunityDraft';

/** Paid and not yet released (an order awaiting payment holds no money). */
const ESCROW_STATUSES = new Set<string>(['PAID', 'PAYMENT_CONFIRMED', 'IN_PROGRESS', 'SHIPPED', 'DELIVERED']);
const CHOICE_CARD =
  `${VENDOR_CARD} flex items-center gap-3 p-4 transition-colors hover:border-border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand`;

const PayoutsDashboard = () => {
  const t = useTranslations('vendors.payouts');
  const locale = useLocale();
  const router = useRouter();
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [amountInvalid, setAmountInvalid] = useState(false);
  // null = not chosen yet: defaults to the Settings currency when funds are held in it.
  const [chosenCurrency, setChosenCurrency] = useState<string | null>(null);
  const [isKycModalOpen, setIsKycModalOpen] = useState(false);
  const [isKycMandatory, setIsKycMandatory] = useState(true);
  const { data: vendorData, loading: vendorLoading } = useQuery<GetMyVendorResponse>(GET_MY_VENDOR);
  const {
    data: dashboardData,
    loading: dashboardLoading,
    error: dashboardError,
    refetch: refetchDashboard,
  } = useQuery<GetVendorDashboardResponse>(GET_VENDOR_DASHBOARD);
  const {
    data: escrowOrdersData,
    loading: escrowOrdersLoading,
    error: escrowError,
    refetch: refetchEscrow,
  } = useQuery<ListVendorOrdersResponse>(LIST_VENDOR_ORDERS, {
    // Every status that holds money in escrow: the query filters by one status only.
    variables: { limit: 100, offset: 0 },
  });
  const {
    data: eligibilityData,
    loading: eligibilityLoading,
    error: eligibilityError,
    refetch: refetchEligibility,
  } = useQuery<GetVendorEligibilityResponse>(GET_VENDOR_ELIGIBILITY);
  const {
    data: payoutAccountsData,
    loading: payoutAccountsLoading,
    error: accountsError,
    refetch: refetchAccounts,
  } = useQuery<MyPayoutAccountsResponse>(MY_PAYOUT_ACCOUNTS);
  const {
    data: paymentIntentsData,
    previousData: previousIntents,
    loading: paymentIntentsLoading,
    error: intentsError,
    refetch: refetchIntents,
  } = useQuery<MyPaymentIntentsResponse>(MY_PAYMENT_INTENTS, {
    variables: { page: currentPage, limit: rowsPerPage },
    fetchPolicy: 'cache-and-network',
  });
  const [requestPayout, { loading: requestingPayout }] = useMutation<{ requestPayout: string }>(REQUEST_PAYOUT);
  const [setPrimaryPayoutAccount, { loading: settingPrimaryPayout }] =
    useMutation<SetPrimaryPayoutAccountResponse>(SET_PRIMARY_PAYOUT_ACCOUNT);
  const canReceivePayout = eligibilityData?.getVendorEligibility?.canReceivePayout ?? false;
  const payoutAccounts = payoutAccountsData?.myPayoutAccounts?.payout_accounts ?? [];

  // Keep the previous page on screen while the next one loads (no full-page loader on paging).
  const intentsData = paymentIntentsData ?? previousIntents;
  const rawIntents = intentsData?.myPaymentIntents?.payment_intents ?? [];
  const totalIntentCount = intentsData?.myPaymentIntents?.total ?? 0;
  const historyRows: HistoryRow[] = rawIntents.map((intent) => ({
    id: intent.id,
    createdAt: intent.created_at,
    purpose: intent.purpose,
    grossAmount: intent.gross_amount,
    currency: intent.currency,
  }));
  const totalPages = Math.max(1, Math.ceil(totalIntentCount / rowsPerPage));

  // Earnings and escrow come from queries that can fail: never show a fake 0.
  // Money is shown in the viewer's Settings currency; each amount is still held and
  // paid out in its own currency, listed under the total when it was converted.
  const { currency: displayCurrency } = useDisplayCurrency();
  const figures = useVendorEarnings();
  const legacyEarnings = dashboardData?.getVendorDashboard?.totalEarnings;
  const earningsText = figures.available
    ? figures.earnings.total !== null
      ? figures.earnings.approximate
        ? t('approxAmount', { amount: figures.earnings.total })
        : figures.earnings.total
      : figures.earnings.converting
        ? null
        : figures.earnings.perCurrency.join(' · ')
    : typeof legacyEarnings === 'number' && Number.isSafeInteger(legacyEarnings) && legacyEarnings === 0
      ? formatMinorExact(0, displayCurrency, locale)
      : null;
  const earningsConverted = figures.available && figures.earnings.approximate;

  const escrowItems = escrowOrdersData?.listVendorOrders?.items;
  const escrowAmounts = useMemo(
    () =>
      (escrowItems ?? [])
        .filter((o) => ESCROW_STATUSES.has(o.status) && !!o.currency && Number.isSafeInteger(o.totalAmount))
        .map((o) => ({ currency: o.currency, amountMinor: o.totalAmount })),
    [escrowItems],
  );
  const escrow = useAmountsInDisplayCurrency(escrowAmounts);

  // A payout is made in a currency the funds are held in (no conversion at payout).
  const withdrawCurrencies: string[] =
    figures.currencies.length > 0 ? figures.currencies : [...OPPORTUNITY_CURRENCIES];
  const currency =
    chosenCurrency && withdrawCurrencies.includes(chosenCurrency)
      ? chosenCurrency
      : withdrawCurrencies.includes(displayCurrency)
        ? displayCurrency
        : withdrawCurrencies[0];

  const executePayout = async (vendorId: string, amountMinor: number, payoutCurrency: string) => {
    // amountMinor is already integer minor units (x100 applied once, in majorToMinor).
    const result = await requestPayout({
      variables: { vendorId, amount: amountMinor, currency: payoutCurrency },
    });
    if (result.error || !result.data?.requestPayout) {
      toast.error(t('payoutFailed'));
      return;
    }
    toast.success(t('payoutRequested'));
    setPayoutAmount('');
  };

  const submitPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const vendorId = vendorData?.getMyVendor?.id;
    if (!vendorId) {
      handleVendorError({
        error: new Error('Vendor profile not found'),
        locale,
        router,
      });
      return;
    }
    const amountMinor = majorToMinor(payoutAmount);
    if (amountMinor === null) {
      setAmountInvalid(true);
      toast.error(t('invalidAmount'));
      return;
    }
    setAmountInvalid(false);

    try {
      if (!canReceivePayout) {
        setIsKycMandatory(true);
        setIsKycModalOpen(true);
        toast.error(t('payoutUnavailable'));
        return;
      }

      await executePayout(vendorId, amountMinor, currency);
    } catch (error) {
      handleVendorError({
        error,
        locale,
        router,
        openKycModal: () => setIsKycModalOpen(true),
      });
    }
  };

  const handleSetPrimary = async (accountId: string) => {
    try {
      const result = await setPrimaryPayoutAccount({
        variables: { payout_account_id: accountId },
        refetchQueries: [{ query: MY_PAYOUT_ACCOUNTS }, { query: GET_VENDOR_ELIGIBILITY }],
      });
      if (result.error || !result.data?.setPrimaryPayoutAccount?.success) {
        toast.error(t('defaultFailed'));
        return;
      }
      toast.success(t('defaultUpdated'));
    } catch (error) {
      handleVendorError({
        error,
        locale,
        router,
      });
    }
  };

  // All queries fire in parallel above (no waterfall). Gate the first paint on
  // the ones whose absence would show a false empty state.
  const criticalLoading =
    (vendorLoading && !vendorData) ||
    (eligibilityLoading && !eligibilityData) ||
    (payoutAccountsLoading && !payoutAccountsData) ||
    (paymentIntentsLoading && !intentsData) ||
    (dashboardLoading && !dashboardData) ||
    (escrowOrdersLoading && !escrowOrdersData);

  if (criticalLoading) {
    return <PageLoader />;
  }

  const retryLink = (onRetry: () => void) => (
    <button type="button" onClick={onRetry} className={VENDOR_LINK}>
      {t('retry')}
    </button>
  );

  return (
    <div className="space-y-6">
      <VendorScreenHeading title={t('title')} subtitle={t('subtitle')} />

      {/* Balance tiles */}
      <section aria-label={t('balances')} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className={`${VENDOR_CARD} p-4`}>
          <div className="flex items-center gap-3">
            <span className={`grid size-11 shrink-0 place-items-center rounded-full ${ICON_CHIP_CLASS}`}>
              <Wallet className="size-5" aria-hidden />
            </span>
            <p className="text-sm font-medium text-text-secondary">{t('walletBalance')}</p>
          </div>
          <p className="mt-3 break-words text-2xl font-bold text-text-primary">{earningsText ?? '—'}</p>
          {dashboardError && !earningsText ? (
            <p className="mt-1 text-sm text-text-secondary">
              {t('loadFailed')} {retryLink(() => void refetchDashboard())}
            </p>
          ) : (
            <p className="mt-1 text-xs text-text-secondary">
              {earningsConverted
                ? t('convertedHint', { amounts: figures.earnings.perCurrency.join(', ') })
                : t('walletBalanceHint')}
            </p>
          )}
        </div>

        <div className={`${VENDOR_CARD} p-4`}>
          <div className="flex items-center gap-3">
            <span className={`grid size-11 shrink-0 place-items-center rounded-full ${ICON_CHIP_CLASS}`}>
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <p className="text-sm font-medium text-text-secondary">{t('escrowAccount')}</p>
          </div>
          <div className="mt-3 break-words">
            {!escrowItems || (escrow.converting && escrow.total === null) ? (
              <p className="text-2xl font-bold text-text-primary">—</p>
            ) : escrow.total !== null ? (
              <>
                <p className="text-2xl font-bold text-text-primary">
                  {escrow.approximate ? t('approxAmount', { amount: escrow.total }) : escrow.total}
                </p>
                {escrow.approximate ? (
                  <p className="mt-1 text-xs text-text-secondary">
                    {t('convertedHint', { amounts: escrow.perCurrency.join(', ') })}
                  </p>
                ) : null}
              </>
            ) : (
              escrow.perCurrency.map((line) => (
                <p key={line} className="text-2xl font-bold text-text-primary">
                  {line}
                </p>
              ))
            )}
          </div>
          {escrowError && !escrowItems ? (
            <p className="mt-1 text-sm text-text-secondary">
              {t('loadFailed')} {retryLink(() => void refetchEscrow())}
            </p>
          ) : (
            <p className="mt-1 text-xs text-text-secondary">{t('escrowDescription')}</p>
          )}
        </div>
      </section>

      {/* Withdraw */}
      <section className={`${VENDOR_CARD} ${VENDOR_CARD_PAD}`}>
        <h2 className={VENDOR_SECTION_TITLE}>{t('withdrawTitle')}</h2>
        <form onSubmit={submitPayout} noValidate className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-[1fr_9rem_auto] sm:items-end">
          <div>
            <label htmlFor="payout-amount" className={VENDOR_LABEL}>{t('amountLabel')}</label>
            <input
              id="payout-amount"
              value={payoutAmount}
              onChange={(e) => {
                setPayoutAmount(e.target.value);
                setAmountInvalid(false);
              }}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder={t('amountPlaceholder')}
              aria-invalid={amountInvalid}
              aria-describedby={amountInvalid ? 'payout-amount-error' : undefined}
              className={VENDOR_INPUT}
            />
          </div>
          <div>
            <label htmlFor="payout-currency" className={VENDOR_LABEL}>{t('currencyLabel')}</label>
            <select
              id="payout-currency"
              value={currency}
              onChange={(e) => setChosenCurrency(e.target.value)}
              className={VENDOR_INPUT}
            >
              {withdrawCurrencies.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={requestingPayout || !!eligibilityError}
            className={`${VENDOR_BTN_PRIMARY} w-full sm:w-auto`}
          >
            {t('withdraw')}
          </button>
        </form>
        {amountInvalid && (
          <p id="payout-amount-error" role="alert" className="mt-2 text-sm text-text-danger">{t('invalidAmount')}</p>
        )}
        {eligibilityError ? (
          <p className="mt-3 text-sm text-text-secondary">
            {t('eligibilityFailed')} {retryLink(() => void refetchEligibility())}
          </p>
        ) : (
          !canReceivePayout && <p className="mt-3 text-sm text-text-warning">{t('payoutUnavailable')}</p>
        )}
      </section>

      {/* Payout accounts */}
      <section className={`${VENDOR_CARD} ${VENDOR_CARD_PAD} space-y-4`}>
        <div>
          <h2 className={VENDOR_SECTION_TITLE}>{t('payoutMethod')}</h2>
          <p className="mt-1 text-sm text-text-secondary">{t('payoutMethodDescription')}</p>
        </div>

        {accountsError && !payoutAccountsData ? (
          <p className="text-sm text-text-secondary">
            {t('accountsFailed')} {retryLink(() => void refetchAccounts())}
          </p>
        ) : payoutAccounts.length > 0 ? (
          <PayoutAccountsList accounts={payoutAccounts} busy={settingPrimaryPayout} onSetDefault={handleSetPrimary} />
        ) : (
          <p className="text-sm text-text-secondary">{t('noAccounts')}</p>
        )}

        <div>
          <h3 className="mb-2 text-sm font-semibold text-text-primary">{t('addPayoutMethod')}</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Link href={`/${locale}/vendors/payouts/setbankaccount`} className={CHOICE_CARD}>
              <span className={`grid size-11 shrink-0 place-items-center rounded-full ${ICON_CHIP_CLASS}`}>
                <Landmark className="size-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-text-primary">{t('addBank')}</span>
                <span className="block text-sm text-text-secondary">{t('addBankHint')}</span>
              </span>
            </Link>
            <Link href={`/${locale}/vendors/payouts/setmomo`} className={CHOICE_CARD}>
              <span className={`grid size-11 shrink-0 place-items-center rounded-full ${ICON_CHIP_CLASS}`}>
                <Smartphone className="size-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-text-primary">{t('addMomo')}</span>
                <span className="block text-sm text-text-secondary">{t('addMomoHint')}</span>
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* History */}
      <section className={`${VENDOR_CARD} ${VENDOR_CARD_PAD}`}>
        <h2 className={`${VENDOR_SECTION_TITLE} mb-4`}>{t('history')}</h2>
        <PayoutHistory
          rows={historyRows}
          page={currentPage}
          totalPages={totalPages}
          rowsPerPage={rowsPerPage}
          loading={paymentIntentsLoading}
          failed={!!intentsError && !intentsData}
          onRetry={() => void refetchIntents()}
          onPage={setCurrentPage}
          onRowsPerPage={(n) => {
            setRowsPerPage(n);
            setCurrentPage(1);
          }}
        />
      </section>

      <VendorKycRequiredModal
        open={isKycModalOpen}
        mandatory={isKycMandatory}
        onClose={() => {
          setIsKycModalOpen(false);
        }}
      />
    </div>
  );
};

export default PayoutsDashboard;
