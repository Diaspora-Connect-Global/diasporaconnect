"use client";
import React from "react";
import { Plus, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@apollo/client/react";
import { toast } from "sonner";
import { CREATE_PRODUCT, GET_MY_VENDOR, PUBLISH_PRODUCT, REQUEST_VENDOR_UPLOAD_URL } from "@/services/gql/vendor";
import { uploadFileToVendorSignedUrl } from "@/lib/vendor-upload";
import type { GetMyVendorResponse, RequestVendorUploadUrlResponse } from "@/services/gql/types/vendor";
import { handleVendorError } from "@/lib/vendor-error-mapper";
import { cn } from "@/lib/utils";
import VendorKycRequiredModal from "@/components/vendors/VendorKycRequiredModal";
import {
  VENDOR_BTN_PRIMARY,
  VENDOR_BTN_SECONDARY,
  VENDOR_INPUT,
  VendorScreenHeading,
} from "@/components/vendors/shell";
import { BackLink, Field, FormSection, currencyOptions, mutationRefusal } from "@/components/vendors/catalog";
import { SaleTypeSection } from "@/components/vendors/commerce/SaleTypeSection";
import { parseMajorToMinor } from "@/components/vendors/commerce/money";
import {
  EMPTY_PREORDER_FORM,
  validatePreorder,
  type PreorderErrors,
  type PreorderFormState,
} from "@/components/vendors/commerce/preorderForm";
import { useSavePreorder } from "@/components/vendors/commerce/useSavePreorder";

type FormDataType = {
  name: string;
  description: string;
  quantity: string;
  category: string;
  price: string;
  currency: string;
  discount: string;
  applyDiscount: boolean;
};

type ImageType = {
  file: File;
  preview: string;
};

type FieldErrors = Partial<Record<"name" | "description" | "quantity" | "price", string>>;

const EMPTY_FORM: FormDataType = {
  name: "",
  description: "",
  quantity: "",
  category: "Men fashion",
  price: "",
  currency: "GHS",
  discount: "",
  applyDiscount: false,
};

const MAX_IMAGES = 4;

export default function AddProductForm() {
  const t = useTranslations("vendors.products");
  const tForm = useTranslations("vendors.products.form");
  const tCommon = useTranslations("common");
  const tSale = useTranslations("vendors.products.saleType");
  const locale = useLocale();
  const router = useRouter();

  const [formData, setFormData] = React.useState<FormDataType>(EMPTY_FORM);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [images, setImages] = React.useState<ImageType[]>([]);
  const [features, setFeatures] = React.useState<string[]>([]);
  const [newFeature, setNewFeature] = React.useState<string>("");
  const [sizes, setSizes] = React.useState<string[]>([]);
  const [isKycModalOpen, setIsKycModalOpen] = React.useState(false);
  const [preorder, setPreorder] = React.useState<PreorderFormState>(EMPTY_PREORDER_FORM);
  const [preorderErrors, setPreorderErrors] = React.useState<PreorderErrors>({});
  const savePreorder = useSavePreorder();
  const { data: vendorData, loading: vendorLoading } = useQuery<GetMyVendorResponse>(GET_MY_VENDOR);
  const vendorId = vendorData?.getMyVendor?.id;
  const [requestUploadUrl] = useMutation<RequestVendorUploadUrlResponse>(REQUEST_VENDOR_UPLOAD_URL);
  const [createProduct, { loading: creatingProduct }] = useMutation<{ createProduct: string }>(CREATE_PRODUCT);
  const [publishProduct, { loading: publishingProduct }] = useMutation<{ publishProduct: boolean }>(PUBLISH_PRODUCT);
  const busy = vendorLoading || creatingProduct || publishingProduct;
  const currencies = React.useMemo(() => currencyOptions(locale), [locale]);

  const availableSizes = [
    { key: "Small", label: tForm("small") },
    { key: "Medium", label: tForm("medium") },
    { key: "Large", label: tForm("large") },
    { key: "X-Large", label: tForm("xLarge") },
  ];

  const handleInputChange = <K extends keyof FormDataType>(field: K, value: FormDataType[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (field in errors) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const files = Array.from(e.target.files);
    const newImages: ImageType[] = files.map((file) => ({ file, preview: URL.createObjectURL(file) }));
    setImages((prev) => {
      const merged = [...prev, ...newImages];
      merged.slice(MAX_IMAGES).forEach((img) => URL.revokeObjectURL(img.preview));
      return merged.slice(0, MAX_IMAGES);
    });
    e.target.value = "";
  };

  const removeImage = (index: number) => {
    setImages((prev) => {
      const updated = [...prev];
      URL.revokeObjectURL(updated[index].preview);
      updated.splice(index, 1);
      return updated;
    });
  };

  const addFeature = () => {
    if (!newFeature.trim()) return;
    setFeatures((prev) => [...prev, newFeature.trim()]);
    setNewFeature("");
  };

  const removeFeature = (index: number) => {
    setFeatures((prev) => prev.filter((_, i) => i !== index));
  };

  const toggleSize = (size: string) => {
    setSizes((prev) => (prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]));
  };

  const validate = (): boolean => {
    const next: FieldErrors = {};
    const name = formData.name.trim();
    if (!name) next.name = tForm("nameRequired");
    else if (name.length < 3) next.name = tForm("nameTooShort");
    if (!formData.description.trim()) next.description = tForm("descriptionRequired");
    if (!formData.quantity) next.quantity = tForm("quantityRequired");
    const priceNumber = Number(formData.price);
    if (!formData.price) next.price = tForm("priceRequired");
    else if (!Number.isFinite(priceNumber) || priceNumber <= 0) next.price = tForm("priceInvalid");
    setErrors(next);
    const preorderProblems = validatePreorder(preorder, parseMajorToMinor(formData.price), tSale);
    setPreorderErrors(preorderProblems);
    return Object.keys(next).length === 0 && Object.keys(preorderProblems).length === 0;
  };

  const uploadImagesAndGetReadUrls = async (): Promise<string[]> => {
    if (!vendorId || images.length === 0) {
      return [];
    }

    const uploaded: string[] = [];
    for (const image of images) {
      const { data } = await requestUploadUrl({
        variables: {
          vendorId,
          fileName: image.file.name,
          contentType: image.file.type || "image/jpeg",
          fileType: "product-image",
        },
      });

      const uploadPayload = data?.requestUploadUrl ?? data?.requestVendorUploadUrl;
      if (!uploadPayload) {
        throw new Error("Failed to request upload URL");
      }

      await uploadFileToVendorSignedUrl(uploadPayload.uploadUrl, image.file, image.file.type);
      uploaded.push(uploadPayload.readUrl);
    }

    return uploaded;
  };

  const createProductDraft = async (): Promise<string | null> => {
    if (!vendorId) {
      handleVendorError({ error: new Error("Vendor profile not found"), locale, router });
      return null;
    }
    if (!validate()) {
      toast.error(tForm("completeRequired"));
      return null;
    }

    const imageUrls = await uploadImagesAndGetReadUrls();

    // Major units typed by the seller -> integer minor units, converted exactly once, here.
    const result = await createProduct({
      variables: {
        vendorId,
        title: formData.name.trim(),
        description: formData.description.trim(),
        price: Math.round(Number(formData.price) * 100),
        currency: formData.currency,
        inventoryCount: Number(formData.quantity),
        productType: "PHYSICAL",
        images: imageUrls,
        tags: [...features, ...sizes],
      },
    });

    const refusal = mutationRefusal(result, (d) => d.createProduct);
    if (refusal) {
      handleVendorError({ error: refusal, locale, router, openKycModal: () => setIsKycModalOpen(true) });
      return null;
    }
    const productId = result.data?.createProduct ?? null;
    if (!productId) return null;

    // The listing exists now; the sale type is saved on top of it. If that part is refused the
    // vendor is taken to the edit screen (instead of retrying here and creating a duplicate).
    const preorderSaved = await savePreorder(productId, preorder, { isEdit: false, hadPreorder: false });
    if (!preorderSaved) {
      router.push(`/${locale}/vendors/products/${productId}/edit`);
      return null;
    }
    return productId;
  };

  const resetForm = () => {
    images.forEach((img) => URL.revokeObjectURL(img.preview));
    setFormData(EMPTY_FORM);
    setErrors({});
    setPreorder(EMPTY_PREORDER_FORM);
    setPreorderErrors({});
    setImages([]);
    setFeatures([]);
    setSizes([]);
  };

  const run = async (after: (productId: string) => Promise<void> | void) => {
    try {
      const productId = await createProductDraft();
      if (!productId) return;
      await after(productId);
    } catch (error) {
      handleVendorError({ error, locale, router, openKycModal: () => setIsKycModalOpen(true) });
    }
  };

  const handleSaveDraft = () =>
    run(() => {
      toast.success(tForm("savedAsDraft"));
    });

  const handleSaveAndAddAnother = () =>
    run(() => {
      toast.success(tForm("savedReadyAnother"));
      resetForm();
    });

  const handleSaveAndPreview = () =>
    run(async (productId) => {
      const result = await publishProduct({ variables: { productId } });
      const refusal = mutationRefusal(result, (d) => d.publishProduct);
      if (refusal) {
        handleVendorError({ error: refusal, locale, router, openKycModal: () => setIsKycModalOpen(true) });
        return;
      }
      toast.success(t("published"));
      router.push(`/${locale}/vendors/products`);
    });

  const errId = (key: keyof FieldErrors) => (errors[key] ? `${key}-error` : undefined);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <VendorScreenHeading
        back={<BackLink href="/vendors/products" label={tForm("backToProducts")} />}
        title={t("addNewProduct")}
      />

      <FormSection title={tForm("detailsTitle")}>
        <Field id="product-name" label={tForm("name")} error={errors.name}>
          <input
            id="product-name"
            type="text"
            value={formData.name}
            maxLength={200}
            onChange={(e) => handleInputChange("name", e.target.value)}
            placeholder={tForm("namePlaceholder")}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errId("name")}
            className={VENDOR_INPUT}
          />
        </Field>
        <Field id="product-description" label={tForm("description")} error={errors.description}>
          <textarea
            id="product-description"
            value={formData.description}
            onChange={(e) => handleInputChange("description", e.target.value)}
            placeholder={tForm("descriptionPlaceholder")}
            rows={4}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={errId("description")}
            className={cn(VENDOR_INPUT, "resize-none")}
          />
        </Field>
        <Field id="product-category" label={tForm("productCategory")}>
          <select
            id="product-category"
            value={formData.category}
            onChange={(e) => handleInputChange("category", e.target.value)}
            className={VENDOR_INPUT}
          >
            <option value="Men fashion">{t("menFashion")}</option>
            <option value="Women fashion">{t("womenFashion")}</option>
            <option value="Electronics">{tForm("electronics")}</option>
            <option value="Home & Garden">{tForm("homeGarden")}</option>
          </select>
        </Field>
      </FormSection>

      <FormSection title={tForm("imagesTitle")} description={tForm("imagesHint", { max: MAX_IMAGES })}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {images.map((img, index) => (
            <div key={img.preview} className="relative aspect-square overflow-hidden rounded-xl bg-surface-subtle">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.preview} alt={tForm("productImage", { number: index + 1 })} className="size-full object-cover" />
              <button
                type="button"
                onClick={() => removeImage(index)}
                className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-surface-default text-text-danger shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
                aria-label={tCommon("removeImage")}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          ))}

          {images.length < MAX_IMAGES && (
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border-subtle text-text-secondary focus-within:ring-2 focus-within:ring-text-brand hover:bg-surface-subtle">
              <input type="file" accept="image/*" multiple onChange={handleImageUpload} className="sr-only" />
              <Plus className="size-6" aria-hidden="true" />
              <span className="px-2 text-center text-xs font-medium">{tForm("addImageOfProduct")}</span>
            </label>
          )}
        </div>
      </FormSection>

      <FormSection title={tForm("pricingTitle")}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field id="product-price" label={t("price")} error={errors.price}>
            <input
              id="product-price"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={formData.price}
              onChange={(e) => handleInputChange("price", e.target.value)}
              aria-invalid={Boolean(errors.price)}
              aria-describedby={errId("price")}
              className={VENDOR_INPUT}
            />
          </Field>
          <Field id="product-currency" label={tForm("currency")}>
            <select
              id="product-currency"
              value={formData.currency}
              onChange={(e) => handleInputChange("currency", e.target.value)}
              className={VENDOR_INPUT}
            >
              {currencies.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          <Field id="product-quantity" label={tForm("quantity")} error={errors.quantity}>
            <input
              id="product-quantity"
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              value={formData.quantity}
              onChange={(e) => handleInputChange("quantity", e.target.value)}
              placeholder={tForm("quantityPlaceholder")}
              aria-invalid={Boolean(errors.quantity)}
              aria-describedby={errId("quantity")}
              className={VENDOR_INPUT}
            />
          </Field>
        </div>
        <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-3">
          <Field id="product-discount" label={tForm("discount")}>
            <input
              id="product-discount"
              type="number"
              inputMode="decimal"
              min="0"
              value={formData.discount}
              onChange={(e) => handleInputChange("discount", e.target.value)}
              className={VENDOR_INPUT}
            />
          </Field>
          <label htmlFor="applyDiscount" className="flex min-h-11 items-center gap-2 text-sm text-text-primary sm:col-span-2">
            <input
              type="checkbox"
              id="applyDiscount"
              checked={formData.applyDiscount}
              onChange={(e) => handleInputChange("applyDiscount", e.target.checked)}
              className="size-4"
            />
            {tForm("applyDiscount")}
          </label>
        </div>
      </FormSection>

      <SaleTypeSection
        state={preorder}
        onChange={(patch) => {
          setPreorder((prev) => ({ ...prev, ...patch }));
          setPreorderErrors({});
        }}
        errors={preorderErrors}
        currency={formData.currency}
        locale={locale}
        isEdit={false}
      />

      <FormSection title={tForm("optionsTitle")}>
        <div>
          <label htmlFor="product-feature" className="mb-1.5 block text-sm font-medium text-text-primary">
            {tForm("productFeatures")}
          </label>
          <div className="flex gap-2">
            <input
              id="product-feature"
              type="text"
              value={newFeature}
              onChange={(e) => setNewFeature(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addFeature();
                }
              }}
              className={cn(VENDOR_INPUT, "min-w-0 flex-1")}
            />
            <button type="button" onClick={addFeature} className={cn(VENDOR_BTN_SECONDARY, "shrink-0")}>
              {tForm("addFeature")}
            </button>
          </div>
          {features.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {features.map((feature, index) => (
                <li
                  key={`${feature}-${index}`}
                  className="inline-flex max-w-full items-center gap-1 rounded-full bg-surface-subtle py-1 pl-3 pr-1 text-sm text-text-primary"
                >
                  <span className="min-w-0 break-words">{feature}</span>
                  <button
                    type="button"
                    onClick={() => removeFeature(index)}
                    className="grid size-6 shrink-0 place-items-center rounded-full text-text-secondary hover:text-text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
                    aria-label={tForm("removeFeature", { name: feature })}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div role="group" aria-labelledby="product-size-label">
          <span id="product-size-label" className="mb-1.5 block text-sm font-medium text-text-primary">
            {tForm("size")}
          </span>
          <div className="flex flex-wrap gap-2">
            {availableSizes.map((size) => {
              const active = sizes.includes(size.key);
              return (
                <button
                  key={size.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleSize(size.key)}
                  className={cn(
                    "min-h-9 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand",
                    active
                      ? "border-border-brand bg-surface-brand-light text-text-brand"
                      : "border-border-subtle bg-surface-default text-text-secondary hover:bg-surface-subtle",
                  )}
                >
                  {size.label}
                </button>
              );
            })}
          </div>
        </div>
      </FormSection>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row">
          <button type="button" onClick={handleSaveDraft} disabled={busy} className={VENDOR_BTN_SECONDARY}>
            {creatingProduct || publishingProduct ? tCommon("saving") : tForm("saveToDraft")}
          </button>
          <button type="button" onClick={handleSaveAndAddAnother} disabled={busy} className={VENDOR_BTN_SECONDARY}>
            {tForm("saveAndAnother")}
          </button>
        </div>
        <button type="button" onClick={handleSaveAndPreview} disabled={busy} className={cn(VENDOR_BTN_PRIMARY, "w-full sm:w-auto")}>
          {tForm("saveAndPreview")}
        </button>
      </div>

      <VendorKycRequiredModal open={isKycModalOpen} onClose={() => setIsKycModalOpen(false)} />
    </div>
  );
}
