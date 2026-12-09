"use client";

import { useEffect } from "react";
import { useQuery } from "@apollo/client/react";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { GET_MY_VENDOR } from "@/services/gql/vendor";
import type { GetMyVendorResponse } from "@/services/gql/types/vendor";
import { handleVendorError } from "@/lib/vendor-error-mapper";
import PageLoader from "@/components/custom/PageLoader";
import { VendorFrame } from "@/components/vendors/shell";
import { VendorOfferingProvider } from "@/components/vendors/offering";

/**
 * The vendor workspace sits inside the app's main shell (header + bottom nav),
 * like every other redesigned section; it used to draw its own header and
 * sidebar. Only sellers get in: anyone without a vendor goes to /becomeavendor.
 */
export default function VendorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const locale = useLocale();
  const { data, loading, error } = useQuery<GetMyVendorResponse>(GET_MY_VENDOR);

  useEffect(() => {
    if (error) {
      handleVendorError({ error, locale, router });
      return;
    }
    if (loading) return;
    if (!data?.getMyVendor) {
      router.replace(`/${locale}/becomeavendor`);
    }
  }, [data, error, loading, locale, router]);

  // The main shell is already on screen, so this is the page loader, not the
  // full-screen boot loader. Also covers the moment before the redirect lands.
  if (loading || !data?.getMyVendor) {
    return <PageLoader />;
  }

  return (
    <VendorOfferingProvider>
      <VendorFrame storeName={data.getMyVendor.displayName}>{children}</VendorFrame>
    </VendorOfferingProvider>
  );
}
