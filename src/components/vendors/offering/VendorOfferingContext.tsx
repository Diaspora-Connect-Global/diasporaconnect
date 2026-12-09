'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';

import { GET_MY_VENDOR_BUSINESS, type MyVendorBusiness, type VendorOffering } from '@/services/gql/vendorVerification';

interface VendorOfferingValue {
  /** `null` while it is still loading: render nothing kind-specific until it is known. */
  offering: VendorOffering | null;
  business: MyVendorBusiness | null;
  /** The read failed (e.g. a gateway without the new fields). The workspace then behaves as before: both kinds. */
  failed: boolean;
  refetch: () => Promise<unknown>;
}

const Ctx = createContext<VendorOfferingValue>({ offering: null, business: null, failed: false, refetch: async () => undefined });

export const offersProducts = (o: VendorOffering | null) => o === 'PRODUCTS' || o === 'BOTH';
export const offersServices = (o: VendorOffering | null) => o === 'SERVICES' || o === 'BOTH';

/**
 * Reads the signed-in vendor's offering once for the whole workspace. A failed
 * read (older gateway) falls back to BOTH, which is what every existing vendor
 * is, so nothing disappears; it never toasts (`silentErrors`).
 */
export function VendorOfferingProvider({ children }: { children: ReactNode }) {
  const { data, loading, error, refetch } = useQuery<{ getMyVendor: MyVendorBusiness | null }>(GET_MY_VENDOR_BUSINESS, {
    context: { silentErrors: true },
  });

  const value = useMemo<VendorOfferingValue>(() => {
    const business = data?.getMyVendor ?? null;
    const known = !!business || !!error || !loading;
    return {
      offering: business?.offering ?? (known ? 'BOTH' : null),
      business,
      failed: !business && !!error,
      refetch: () => refetch(),
    };
  }, [data, loading, error, refetch]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useVendorOffering(): VendorOfferingValue {
  return useContext(Ctx);
}
