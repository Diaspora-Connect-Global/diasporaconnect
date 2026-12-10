'use client';

import { useMutation } from '@apollo/client/react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { REMOVE_PRODUCT_PREORDER, UPSERT_PRODUCT_PREORDER } from '@/services/gql/commerceVendor';
import type { RemoveProductPreorderResponse, UpsertProductPreorderResponse } from '@/services/gql/types/commerceVendor';

import { refusalFromThrown, refusalOf } from './outcome';
import { toUpsertInput, type PreorderFormState } from './preorderForm';
import { useCommerceError } from './useCommerceError';

/**
 * Saves the sale-type part of a product form AFTER the listing itself was saved (the gateway
 * checks ownership through vendor-service, so this works before the listing has synced).
 * Returns true when nothing is left to fix. On a refusal it toasts the reason by code and
 * returns false, so the caller keeps the vendor on the form.
 */
export function useSavePreorder() {
  const t = useTranslations('vendors.products.saleType');
  const commerceError = useCommerceError();
  const [upsert] = useMutation<UpsertProductPreorderResponse>(UPSERT_PRODUCT_PREORDER);
  const [remove] = useMutation<RemoveProductPreorderResponse>(REMOVE_PRODUCT_PREORDER);

  return async (productId: string, state: PreorderFormState, opts: { isEdit: boolean; hadPreorder: boolean }): Promise<boolean> => {
    try {
      if (state.saleType === 'NOW') {
        if (!opts.hadPreorder) return true;
        const result = await remove({ variables: { product_id: productId } });
        const refusal = refusalOf(result, (d) => d.removeProductPreorder);
        if (refusal) {
          toast.error(t('partialFailed', { reason: commerceError(refusal, t('saveFailed')) }));
          return false;
        }
        return true;
      }
      const result = await upsert({ variables: { input: toUpsertInput(productId, state, opts.isEdit) } });
      const refusal = refusalOf(result, (d) => d.upsertProductPreorder);
      if (refusal) {
        toast.error(t('partialFailed', { reason: commerceError(refusal, t('saveFailed')) }));
        return false;
      }
      return true;
    } catch (err) {
      toast.error(t('partialFailed', { reason: commerceError(refusalFromThrown(err), t('saveFailed')) }));
      return false;
    }
  };
}
