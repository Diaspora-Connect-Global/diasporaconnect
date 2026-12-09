"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PageLoader from "@/components/custom/PageLoader";
import { VerificationView } from "@/components/vendors/verification/VerificationView";

function Content() {
  const params = useSearchParams();
  return <VerificationView welcome={params.get("welcome") === "1"} />;
}

export default function VendorVerificationPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Content />
    </Suspense>
  );
}
