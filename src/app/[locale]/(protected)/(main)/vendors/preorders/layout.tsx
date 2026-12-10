"use client";

import type { ReactNode } from "react";
import { VendorKindGuard } from "@/components/vendors/offering";

/** Pre-orders are for products, so a services-only vendor gets the friendly panel instead. */
export default function VendorPreordersLayout({ children }: { children: ReactNode }) {
  return <VendorKindGuard kind="products">{children}</VendorKindGuard>;
}
