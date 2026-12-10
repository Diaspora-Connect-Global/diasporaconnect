'use client';

import { useQuery } from '@apollo/client/react';
import { ORDER_SELLER, type OrderSellerData } from '@/services/gql/myOrders';
import { readableSeller } from '@/components/marketplace/DetailParts';

/** The shop's display name for a vendor id (cached; null until known). Never returns the id itself. */
export function useVendorName(vendorId: string | null | undefined): string | null {
  const { data } = useQuery<OrderSellerData>(ORDER_SELLER, {
    variables: { vendorId: vendorId ?? '' },
    skip: !vendorId,
    fetchPolicy: 'cache-first',
    context: { silentErrors: true },
  });
  const name = data?.getVendor?.displayName?.trim();
  return name ? readableSeller(name) || null : null;
}
