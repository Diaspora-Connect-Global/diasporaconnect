"use client";
import React from "react";
import { Package, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@apollo/client/react";
import { toast } from "sonner";
import { DELETE_PRODUCT, LIST_VENDOR_PRODUCTS, PUBLISH_PRODUCT } from "@/services/gql/vendor";
import type { ListVendorProductsResponse } from "@/services/gql/types/vendor";
import { handleVendorError } from "@/lib/vendor-error-mapper";
import { formatMinorExact } from "@/lib/compensation";
import { cn } from "@/lib/utils";
import VendorKycRequiredModal from "@/components/vendors/VendorKycRequiredModal";
import PageLoader from "@/components/custom/PageLoader";
import { EmptyState, ErrorState } from "@/components/feedback";
import { Link } from "@/i18n/navigation";
import { VENDOR_BTN_DANGER, VENDOR_BTN_PRIMARY, VENDOR_BTN_SECONDARY, VendorScreenHeading } from "@/components/vendors/shell";
import {
  ConfirmDeleteDialog,
  ListingCard,
  PageNav,
  StatusFilterTabs,
  mutationRefusal,
  type StatusFilter,
} from "@/components/vendors/catalog";

const PAGE_SIZE = 12;
const SMALL_BTN = "min-h-9 px-3";

export default function ProductsPage() {
  const t = useTranslations("vendors.products");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const locale = useLocale();
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [currentPage, setCurrentPage] = React.useState(1);
  const [isKycModalOpen, setIsKycModalOpen] = React.useState(false);
  const [pendingDelete, setPendingDelete] = React.useState<{ id: string; title: string } | null>(null);
  const offset = (currentPage - 1) * PAGE_SIZE;

  const listVariables = {
    status: statusFilter === "all" ? undefined : statusFilter,
    limit: PAGE_SIZE,
    offset,
  };

  const { data, loading, error, refetch } = useQuery<ListVendorProductsResponse>(LIST_VENDOR_PRODUCTS, {
    variables: listVariables,
  });
  const [publishProduct, { loading: publishing }] = useMutation<{ publishProduct: boolean }>(PUBLISH_PRODUCT);
  const [deleteProduct, { loading: deleting }] = useMutation<{ deleteProduct: boolean }>(DELETE_PRODUCT);

  const handlePublish = async (productId: string) => {
    try {
      const result = await publishProduct({
        variables: { productId },
        refetchQueries: [{ query: LIST_VENDOR_PRODUCTS, variables: listVariables }],
      });
      const refusal = mutationRefusal(result, (d) => d.publishProduct);
      if (refusal) {
        handleVendorError({ error: refusal, locale, router, openKycModal: () => setIsKycModalOpen(true) });
        return;
      }
      toast.success(t("published"));
    } catch (err) {
      handleVendorError({ error: err, locale, router, openKycModal: () => setIsKycModalOpen(true) });
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    const productId = pendingDelete.id;
    try {
      const result = await deleteProduct({
        variables: { productId },
        refetchQueries: [{ query: LIST_VENDOR_PRODUCTS, variables: listVariables }],
      });
      const refusal = mutationRefusal(result, (d) => d.deleteProduct);
      if (refusal) {
        handleVendorError({ error: refusal, locale, router });
      } else {
        toast.success(t("deleted"));
      }
    } catch (err) {
      handleVendorError({ error: err, locale, router });
    } finally {
      setPendingDelete(null);
    }
  };

  const products = data?.listVendorProducts.items ?? [];
  const totalCount = data?.listVendorProducts.totalCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  if (loading && !data) {
    return <PageLoader />;
  }

  const addProductLink = (
    <Link href="/vendors/products/add-product" className={VENDOR_BTN_PRIMARY}>
      <Plus aria-hidden="true" />
      {t("addProduct")}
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
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface-default">
          <EmptyState icon={Package} title={t("noProductsFound")} action={addProductLink} />
        </div>
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <li key={product.id} className="flex min-w-0">
                <ListingCard
                    title={product.title}
                    image={product.images?.[0]}
                    icon={Package}
                    price={formatMinorExact(product.price, product.currency, locale)}
                    status={product.status}
                    statusLabel={product.status === "PUBLISHED" ? t("live") : t("draft")}
                    meta={t("inStock", { count: product.inventoryCount })}
                    actions={
                      <>
                        <Link href={`/vendors/products/${product.id}/edit`} className={cn(VENDOR_BTN_SECONDARY, SMALL_BTN)}>
                          {t("edit")}
                        </Link>
                        <Link href="/marketplace" className={cn(VENDOR_BTN_SECONDARY, SMALL_BTN)}>
                          {t("preview")}
                        </Link>
                        {product.status !== "PUBLISHED" && (
                          <button
                            type="button"
                            onClick={() => handlePublish(product.id)}
                            disabled={publishing}
                            className={cn(VENDOR_BTN_PRIMARY, SMALL_BTN)}
                          >
                            {t("publish")}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPendingDelete({ id: product.id, title: product.title })}
                          disabled={deleting}
                          className={cn(VENDOR_BTN_DANGER, SMALL_BTN)}
                        >
                          {tCommon("delete")}
                        </button>
                      </>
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

      <ConfirmDeleteDialog
        open={pendingDelete !== null}
        title={t("deleteTitle")}
        description={t("deleteDescription", { name: pendingDelete?.title ?? "" })}
        confirmLabel={tCommon("delete")}
        cancelLabel={tCommon("cancel")}
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setPendingDelete(null)}
      />
      <VendorKycRequiredModal open={isKycModalOpen} onClose={() => setIsKycModalOpen(false)} />
    </div>
  );
}
