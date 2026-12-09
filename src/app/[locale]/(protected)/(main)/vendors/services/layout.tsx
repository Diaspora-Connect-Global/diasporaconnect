"use client";

import type { ReactNode } from "react";
import { VendorKindGuard } from "@/components/vendors/offering";

/** Only a vendor who offers services reaches these pages; anyone else gets a friendly panel. */
export default function VendorServicesLayout({ children }: { children: ReactNode }) {
  return <VendorKindGuard kind="services">{children}</VendorKindGuard>;
}
