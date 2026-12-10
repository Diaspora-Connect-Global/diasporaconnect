'use client';

import { useTranslations } from 'next-intl';

import { knownCode, type Refusal } from './outcome';

/** Returns a function turning a refusal into translated text: the code's message, else `fallback`. */
export function useCommerceError() {
  const t = useTranslations('vendors.commerceErrors');
  return (refusal: Refusal, fallback: string): string => {
    const code = knownCode(refusal);
    return code ? t(code) : fallback;
  };
}
