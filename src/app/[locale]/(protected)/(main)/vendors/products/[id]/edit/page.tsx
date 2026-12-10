"use client";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery } from "@apollo/client/react";
import { Package, X } from "lucide-react";
import { toast } from "sonner";
import { UPDATE_PRODUCT, LIST_VENDOR_PRODUCTS } from "@/services/gql/vendor";
import { GET_PRODUCT } from "@/services/gql/marketplace";
import type { GetProductResponse } from "@/services/gql/types/marketplace";
import { handleVendorError } from "@/lib/vendor-error-mapper";
import { cn } from "@/lib/utils";
import PageLoader from "@/components/custom/PageLoader";
import { EmptyState, ErrorState } from "@/components/feedback";
import { Link } from "@/i18n/navigation";
import { VENDOR_BTN_PRIMARY, VENDOR_BTN_SECONDARY, VENDOR_INPUT, VendorScreenHeading } from "@/components/vendors/shell";
import { BackLink, Field, FormSection, mutationRefusal } from "@/components/vendors/catalog";
import { SaleTypeSection } from "@/components/vendors/commerce/SaleTypeSection";
import {
  EMPTY_PREORDER_FORM,
  formFromPreorder,
  validatePreorder,
  type PreorderErrors,
  type PreorderFormState,
} from "@/components/vendors/commerce/preorderForm";
import { useSavePreorder } from "@/components/vendors/commerce/useSavePreorder";
import { PRODUCT_PREORDER } from "@/services/gql/commerceVendor";
import type { ProductPreorderQueryResponse } from "@/services/gql/types/commerceVendor";

type FieldErrors = Partial<Record<"title" | "description" | "price" | "inventory", string>>;

export default function EditProductPage() {
  const params = useParams();
  const productId = params?.id as string;
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("vendors.products");
  const tForm = useTranslations("vendors.products.form");
  const tCommon = useTranslations("common");
  const tSale = useTranslations("vendors.products.saleType");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [inventoryCount, setInventoryCount] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [ready, setReady] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [preorder, setPreorder] = useState<PreorderFormState>(EMPTY_PREORDER_FORM);
  const [preorderErrors, setPreorderErrors] = useState<PreorderErrors>({});
  const [preorderReady, setPreorderReady] = useState(false);
  const savePreorder = useSavePreorder();

  const { data, loading: fetching, error, refetch } = useQuery<GetProductResponse>(GET_PRODUCT, {
    variables: { product_id: productId },
    skip: !productId,
    fetchPolicy: "network-only",
  });

  // A failed or missing pre-order lookup just means "a normal product": it never blocks the edit.
  const { data: preorderData, loading: preorderLoading, refetch: refetchPreorder } = useQuery<ProductPreorderQueryResponse>(PRODUCT_PREORDER, {
    variables: { product_id: productId },
    skip: !productId,
    fetchPolicy: "network-only",
  });
  const savedPreorder = preorderData?.productPreorder?.preorder ?? null;
  const launched = savedPreorder?.stage === "LAUNCHED";

  useEffect(() => {
    if (preorderLoading || preorderReady) return;
    if (savedPreorder && !launched) setPreorder(formFromPreorder(savedPreorder));
    setPreorderReady(true);
  }, [preorderLoading, preorderReady, savedPreorder, launched]);

  useEffect(() => {
    const p = data?.getProduct?.product;
    if (p && !ready) {
      setTitle(p.title ?? "");
      setDescription(p.description ?? "");
      // Minor units on the wire -> major units for the input: divided exactly once, here.
      setPrice(((p.price ?? 0) / 100).toFixed(2));
      setInventoryCount(String(p.inventory_count ?? ""));
      setTags(p.tags ?? []);
      setReady(true);
    }
  }, [data, ready]);

  const [updateProduct, { loading: saving }] = useMutation<{ updateProduct: boolean }>(UPDATE_PRODUCT);

  const addTag = () => {
    const val = tagInput.trim();
    if (val && !tags.includes(val)) setTags((prev) => [...prev, val]);
    setTagInput("");
  };

  const removeTag = (tag: string) => setTags((prev) => prev.filter((x) => x !== tag));

  const clear = (key: keyof FieldErrors) => setErrors((prev) => ({ ...prev, [key]: undefined }));

  const handleSave = async () => {
    const next: FieldErrors = {};
    if (!title.trim()) next.title = tForm("nameRequired");
    else if (title.trim().length < 3) next.title = tForm("nameTooShort");
    if (!description.trim()) next.description = tForm("descriptionRequired");
    if (!inventoryCount) next.inventory = tForm("quantityRequired");
    // Major units typed by the seller -> integer minor units, converted exactly once, here.
    const priceMinor = Math.round(Number(price) * 100);
    if (!price) next.price = tForm("priceRequired");
    else if (!Number.isFinite(priceMinor) || priceMinor <= 0) next.price = tForm("priceInvalid");
    setErrors(next);
    const preorderProblems = launched ? {} : validatePreorder(preorder, Number.isFinite(priceMinor) ? priceMinor : null, tSale);
    setPreorderErrors(preorderProblems);
    if (Object.keys(next).length > 0 || Object.keys(preorderProblems).length > 0) {
      toast.error(tForm("completeRequired"));
      return;
    }
    try {
      const result = await updateProduct({
        variables: {
          productId,
          title: title.trim(),
          description: description.trim(),
          price: priceMinor,
          inventoryCount: Number(inventoryCount),
          tags,
        },
        refetchQueries: [{ query: LIST_VENDOR_PRODUCTS }],
      });
      const refusal = mutationRefusal(result, (d) => d.updateProduct);
      if (refusal) {
        handleVendorError({ error: refusal, locale, router });
        return;
      }
      if (!launched) {
        const preorderSaved = await savePreorder(productId, preorder, { isEdit: true, hadPreorder: Boolean(savedPreorder) });
        if (!preorderSaved) return;
      }
      toast.success(tForm("updated"));
      router.push(`/${locale}/vendors/products`);
    } catch (err) {
      handleVendorError({ error: err, locale, router });
    }
  };

  if ((fetching && !ready) || (ready && !preorderReady)) {
    return <PageLoader />;
  }

  if (error && !data) {
    return (
      <ErrorState
        title={t("loadError")}
        description={t("loadErrorHint")}
        retryLabel={t("retry")}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  if (!data?.getProduct?.product && !fetching) {
    return (
      <EmptyState
        icon={Package}
        title={tForm("notFound")}
        action={
          <Link href="/vendors/products" className={VENDOR_BTN_SECONDARY}>
            {tForm("backToProducts")}
          </Link>
        }
      />
    );
  }

  const currency = data?.getProduct?.product?.currency;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <VendorScreenHeading
        back={<BackLink href="/vendors/products" label={tForm("backToProducts")} />}
        title={t("editProduct")}
      />

      <FormSection title={tForm("detailsTitle")}>
        <Field id="edit-title" label={tForm("productName")} error={errors.title}>
          <input
            id="edit-title"
            type="text"
            value={title}
            maxLength={200}
            onChange={(e) => {
              setTitle(e.target.value);
              clear("title");
            }}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? "edit-title-error" : undefined}
            className={VENDOR_INPUT}
          />
        </Field>
        <Field id="edit-description" label={tForm("description")} error={errors.description}>
          <textarea
            id="edit-description"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              clear("description");
            }}
            rows={4}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={errors.description ? "edit-description-error" : undefined}
            className={cn(VENDOR_INPUT, "resize-none")}
          />
        </Field>
      </FormSection>

      <FormSection title={tForm("pricingTitle")}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="edit-price" label={currency ? tForm("priceWithCurrency", { currency }) : tForm("price")} error={errors.price}>
            <input
              id="edit-price"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={price}
              onChange={(e) => {
                setPrice(e.target.value);
                clear("price");
              }}
              aria-invalid={Boolean(errors.price)}
              aria-describedby={errors.price ? "edit-price-error" : undefined}
              className={VENDOR_INPUT}
            />
          </Field>
          <Field id="edit-inventory" label={tForm("quantity")} error={errors.inventory}>
            <input
              id="edit-inventory"
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              value={inventoryCount}
              onChange={(e) => {
                setInventoryCount(e.target.value);
                clear("inventory");
              }}
              aria-invalid={Boolean(errors.inventory)}
              aria-describedby={errors.inventory ? "edit-inventory-error" : undefined}
              className={VENDOR_INPUT}
            />
          </Field>
        </div>
      </FormSection>

      <SaleTypeSection
        state={preorder}
        onChange={(patch) => {
          setPreorder((prev) => ({ ...prev, ...patch }));
          setPreorderErrors({});
        }}
        errors={preorderErrors}
        currency={currency ?? "GHS"}
        locale={locale}
        isEdit
        launched={launched}
        productId={productId}
        productLinks={savedPreorder ? savedPreorder.product_links : undefined}
        onLinksChanged={() => void refetchPreorder()}
      />

      <FormSection title={tForm("tags")}>
        {tags.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <li
                key={tag}
                className="inline-flex max-w-full items-center gap-1 rounded-full bg-surface-subtle py-1 pl-3 pr-1 text-sm text-text-primary"
              >
                <span className="min-w-0 break-words">{tag}</span>
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  className="grid size-6 shrink-0 place-items-center rounded-full text-text-secondary hover:text-text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
                  aria-label={tForm("removeFeature", { name: tag })}
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <input
            id="edit-tag"
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addTag();
              }
            }}
            placeholder={tForm("tagPlaceholder")}
            aria-label={tForm("tags")}
            className={cn(VENDOR_INPUT, "min-w-0 flex-1")}
          />
          <button type="button" onClick={addTag} className={cn(VENDOR_BTN_SECONDARY, "shrink-0")}>
            {tForm("addTag")}
          </button>
        </div>
      </FormSection>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link href="/vendors/products" className={VENDOR_BTN_SECONDARY}>
          {tCommon("cancel")}
        </Link>
        <button type="button" onClick={handleSave} disabled={saving} className={cn(VENDOR_BTN_PRIMARY, "w-full sm:w-auto")}>
          {saving ? tCommon("saving") : tForm("saveChanges")}
        </button>
      </div>
    </div>
  );
}
