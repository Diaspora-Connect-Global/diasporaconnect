"use client";
import React from "react";
import { Briefcase, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@apollo/client/react";
import { toast } from "sonner";
import { LIST_VENDOR_SERVICE_PACKAGES, PUBLISH_SERVICE_PACKAGE } from "@/services/gql/vendor";
import type { ListVendorServicePackagesResponse } from "@/services/gql/types/vendor";
import { handleVendorError } from "@/lib/vendor-error-mapper";
import { formatMinorExact } from "@/lib/compensation";
import { cn } from "@/lib/utils";
import VendorKycRequiredModal from "@/components/vendors/VendorKycRequiredModal";
import PageLoader from "@/components/custom/PageLoader";
import { EmptyState, ErrorState } from "@/components/feedback";
import { Link } from "@/i18n/navigation";
import { VENDOR_BTN_PRIMARY, VendorScreenHeading } from "@/components/vendors/shell";
import { ListingCard, PageNav, StatusFilterTabs, mutationRefusal, type StatusFilter } from "@/components/vendors/catalog";

const PAGE_SIZE = 12;

export default function ServicesPage() {
  const t = useTranslations("vendors.services");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [currentPage, setCurrentPage] = React.useState(1);
  const [isKycModalOpen, setIsKycModalOpen] = React.useState(false);
  const offset = (currentPage - 1) * PAGE_SIZE;

  const listVariables = {
    status: statusFilter === "all" ? undefined : statusFilter,
    limit: PAGE_SIZE,
    offset,
  };

  const { data, loading, error, refetch } = useQuery<ListVendorServicePackagesResponse>(LIST_VENDOR_SERVICE_PACKAGES, {
    variables: listVariables,
  });
  const [publishServicePackage, { loading: publishing }] = useMutation<{ publishServicePackage: boolean }>(PUBLISH_SERVICE_PACKAGE);

  const handlePublish = async (packageId: string) => {
    try {
      const result = await publishServicePackage({
        variables: { packageId },
        refetchQueries: [{ query: LIST_VENDOR_SERVICE_PACKAGES, variables: listVariables }],
      });
      const refusal = mutationRefusal(result, (d) => d.publishServicePackage);
      if (refusal) {
        handleVendorError({ error: refusal, locale, router, openKycModal: () => setIsKycModalOpen(true) });
        return;
      }
      toast.success(t("published"));
    } catch (err) {
      handleVendorError({ error: err, locale, router, openKycModal: () => setIsKycModalOpen(true) });
    }
  };

  const services = data?.listVendorServicePackages.items ?? [];
  const totalCount = data?.listVendorServicePackages.totalCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  if (loading && !data) {
    return <PageLoader />;
  }

  const addServiceLink = (
    <Link href="/vendors/services/add" className={VENDOR_BTN_PRIMARY}>
      <Plus aria-hidden="true" />
      {t("addService")}
    </Link>
  );

  return (
    <div className="space-y-6">
      <VendorScreenHeading title={t("title")} />

      <StatusFilterTabs
        value={statusFilter}
        onChange={(next) => {
          setStatusFilter(next);
          setCurrentPage(1);
        }}
        labels={{ all: t("all"), PUBLISHED: t("live"), DRAFT: t("draft") }}
        ariaLabel={t("status")}
      />

      {error && !data ? (
        <ErrorState
          title={t("loadError")}
          description={t("loadErrorHint")}
          retryLabel={t("retry")}
          onRetry={() => {
            void refetch();
          }}
        />
      ) : services.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface-default">
          <EmptyState icon={Briefcase} title={t("noServicesFound")} action={addServiceLink} />
        </div>
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <li key={service.id} className="flex min-w-0">
                <ListingCard
                  title={service.title}
                  icon={Briefcase}
                  price={formatMinorExact(service.basePrice, service.currency, locale)}
                  status={service.status}
                  statusLabel={service.status === "PUBLISHED" ? t("live") : t("draft")}
                  meta={t("milestoneCount", { count: service.milestones?.length ?? 0 })}
                  actions={
                    service.status !== "PUBLISHED" ? (
                      <button
                        type="button"
                        onClick={() => handlePublish(service.id)}
                        disabled={publishing}
                        className={cn(VENDOR_BTN_PRIMARY, "min-h-9 px-3")}
                      >
                        {t("publish")}
                      </button>
                    ) : null
                  }
                />
              </li>
            ))}
          </ul>
          <PageNav
            page={currentPage}
            totalPages={totalPages}
            onPage={setCurrentPage}
            pageLabel={t("page", { current: currentPage, total: totalPages })}
            previousLabel={tCommon("previousPage")}
            nextLabel={tCommon("nextPage")}
          />
        </>
      )}

      <VendorKycRequiredModal open={isKycModalOpen} onClose={() => setIsKycModalOpen(false)} />
    </div>
  );
}
