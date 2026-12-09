"use client"
import { CheckCircle2 } from "lucide-react";
import { PageShell, ContentWithRail } from "@/components/vendor-onboarding/PageShell";
import { BenefitsRail } from "@/components/vendor-onboarding/BenefitsRail";
import { Section } from "@/components/redesign/Section";
import PageLoader from "@/components/custom/PageLoader";
import { Link } from "@/i18n/navigation";
import { VENDOR_BTN_PRIMARY, VENDOR_BTN_SECONDARY } from "@/components/vendors/shell/vendorUi";
import { GET_MY_VENDOR_BUSINESS, type MyVendorBusiness } from "@/services/gql/vendorVerification";
import { useQuery } from "@apollo/client/react";
import React from "react";
import { useTranslations } from "next-intl";

export default function VendorReadyPage() {
    const t = useTranslations("vendors.status");
    // What the vendor really offers, read from their account (it used to be a
    // hard-coded "product"). A read that fails (older gateway) counts as BOTH.
    const { data, loading, error } = useQuery<{ getMyVendor: MyVendorBusiness | null }>(GET_MY_VENDOR_BUSINESS, {
        context: { silentErrors: true },
    });

    if (loading && !data) return <PageLoader />;

    const vendor = data?.getMyVendor ?? null;
    if (!vendor && !error) {
        return (
            <PageShell>
                <Section labelledBy="vendor-status-title" className="mx-auto max-w-xl">
                    <h1 id="vendor-status-title" className="text-xl font-bold text-text-primary">{t("linkBroken")}</h1>
                </Section>
            </PageShell>
        );
    }

    const offering = vendor?.offering ?? "BOTH";
    const sellsProducts = offering === "PRODUCTS" || offering === "BOTH";
    const sellsServices = offering === "SERVICES" || offering === "BOTH";

    return (
        <PageShell>
            <ContentWithRail rail={<BenefitsRail />}>
                <Section labelledBy="vendor-status-title" testId="vendor-ready" className="sm:p-6">
                    <div className="flex items-start gap-4">
                        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-surface-success text-text-success">
                            <CheckCircle2 className="size-6" aria-hidden />
                        </span>
                        <h1 id="vendor-status-title" className="min-w-0 pt-2 text-xl font-bold leading-tight text-text-primary sm:text-2xl">
                            {t("accountReady")}
                        </h1>
                    </div>

                    <div className="mt-5 border-t border-border-subtle pt-5">
                        <h2 className="text-lg font-bold text-text-primary">
                            {sellsProducts ? t("listFirstProduct") : t("listFirstService")}
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-text-secondary sm:text-base">
                            {sellsProducts ? t("listFirstProductDescription") : t("listFirstServiceDescription")}
                        </p>

                        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                            <Link href="/vendors" prefetch={false} className={VENDOR_BTN_SECONDARY}>
                                {t("goToDashboard")}
                            </Link>
                            <div className="flex flex-wrap items-center gap-2">
                                {sellsProducts && (
                                    <Link href="/vendors/products/add-product" prefetch={false} className={VENDOR_BTN_PRIMARY}>
                                        {t("listProduct")}
                                    </Link>
                                )}
                                {sellsServices && (
                                    <Link href="/vendors/services/add" prefetch={false} className={sellsProducts ? VENDOR_BTN_SECONDARY : VENDOR_BTN_PRIMARY}>
                                        {t("listService")}
                                    </Link>
                                )}
                            </div>
                        </div>
                    </div>
                </Section>
            </ContentWithRail>
        </PageShell>
    );
}
