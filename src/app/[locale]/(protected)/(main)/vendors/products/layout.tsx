"use client";

import type { ReactNode } from "react";
import { VendorKindGuard } from "@/components/vendors/offering";

/** Only a vendor who offers products reaches these pages; anyone else gets a friendly panel. */
export default function VendorProductsLayout({ children }: { children: ReactNode }) {
  return <VendorKindGuard kind="products">{children}</VendorKindGuard>;
}
