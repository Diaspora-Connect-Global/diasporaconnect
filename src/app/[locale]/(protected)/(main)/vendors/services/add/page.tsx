/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import React, { useState } from 'react';
import { Plus, Minus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@apollo/client/react';
import { toast } from 'sonner';
import {
  ADD_MILESTONE,
  CREATE_SERVICE_PACKAGE,
  GET_MY_VENDOR,
  PUBLISH_SERVICE_PACKAGE,
} from '@/services/gql/vendor';
import type { GetMyVendorResponse } from '@/services/gql/types/vendor';
import { handleVendorError } from '@/lib/vendor-error-mapper';
import VendorKycRequiredModal from '@/components/vendors/VendorKycRequiredModal';
import { cn } from '@/lib/utils';
import {
  VENDOR_BTN_PRIMARY,
  VENDOR_BTN_SECONDARY,
  VENDOR_INPUT,
  VendorScreenHeading,
} from '@/components/vendors/shell';
import { BackLink, Field, FormSection, currencyOptions } from '@/components/vendors/catalog';
import { readMutationOutcome, refusalMessageKey } from '@/lib/mutationOutcome';

type Step = 1 | 2;

/** Seller-typed major-unit amount; accepts a decimal comma ("12,50") as well as a point. */
const parseMajor = (value: string) => Number.parseFloat(value.trim().replace(',', '.'));
type PricingMode = 'single' | 'multiple';

const AddServiceFlow = () => {
  const t = useTranslations('vendors.services');
  const tForm = useTranslations('vendors.services.form');
  const tCommon = useTranslations('common');
  // Root-scoped on purpose: `refusalMessageKey` returns a FULLY QUALIFIED
  // key path (e.g. 'vendors.errors.not_found'), so it must be handed to an
  // UNSCOPED translator or next-intl prefixes the scope and resolves nothing.
  const tRoot = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const currencies = React.useMemo(() => currencyOptions(locale), [locale]);

  const [currentStep, setCurrentStep] = useState<Step>(1);
  const [pricingMode, setPricingMode] = useState<PricingMode>('single');
  
  // Step 1 state
  const [serviceTitle, setServiceTitle] = useState('');
  const [serviceCategory, setServiceCategory] = useState('');
  const [description, setDescription] = useState('');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ title?: string; description?: string; price?: string }>({});

  // Step 2 - Single pricing state
  const [singlePrice, setSinglePrice] = useState('0.00');
  const [currency, setCurrency] = useState('GHS');
  const [billingType, setBillingType] = useState('');
  const [addExtras, setAddExtras] = useState(false);

  // Step 2 - Multiple pricing state
  const [packages, setPackages] = useState([
    { id: 'basic', name: tForm('basic'), price: '0.00', features: '', duration: '', revisions: 0 },
    { id: 'standard', name: tForm('standard'), price: '0.00', features: '', duration: '', revisions: 0 },
    { id: 'premium', name: tForm('premium'), price: '0.00', features: '', duration: '', revisions: 0 },
  ]);
  const [isKycModalOpen, setIsKycModalOpen] = useState(false);
  const { data: vendorData, loading: vendorLoading } = useQuery<GetMyVendorResponse>(GET_MY_VENDOR);
  const vendorId = vendorData?.getMyVendor?.id;
  const [createServicePackage, { loading: creatingPackage }] = useMutation<{ createServicePackage: string }>(CREATE_SERVICE_PACKAGE);
  const [addMilestone] = useMutation<{ addMilestone: string }>(ADD_MILESTONE);
  const [publishServicePackage, { loading: publishingPackage }] = useMutation<{ publishServicePackage: boolean }>(PUBLISH_SERVICE_PACKAGE);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const updatePackage = (id: string, field: string, value: any) => {
    setPackages(packages.map(pkg => 
      pkg.id === id ? { ...pkg, [field]: value } : pkg
    ));
  };

  const parseEstimatedDuration = () => {
    const candidate = pricingMode === 'single' ? billingType : packages[0]?.duration ?? '';
    const parsed = Number.parseInt(candidate.replace(/\D/g, ''), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 7;
  };

  const deriveBasePrice = () => {
    if (pricingMode === 'single') {
      return parseMajor(singlePrice) || 0;
    }
    const prices = packages.map((pkg) => parseMajor(pkg.price) || 0).filter((value) => value > 0);
    return prices[0] ?? 0;
  };

  const createDraftServicePackage = async (): Promise<string | null> => {
    if (!vendorId) {
      handleVendorError({
        error: new Error('Vendor profile not found'),
        locale,
        router,
      });
      return null;
    }
    const basePrice = deriveBasePrice();
    const nextErrors: { title?: string; description?: string; price?: string } = {};
    if (!serviceTitle.trim()) nextErrors.title = tForm('titleRequired');
    else if (serviceTitle.trim().length < 3) nextErrors.title = tForm('titleTooShort');
    if (!description.trim()) nextErrors.description = tForm('descriptionRequired');
    if (!(basePrice > 0)) nextErrors.price = tForm('priceInvalid');
    setErrors(nextErrors);
    if (nextErrors.title || nextErrors.description) {
      toast.error(tForm('titleAndDescriptionRequired'));
      return null;
    }
    if (nextErrors.price) {
      toast.error(tForm('priceInvalid'));
      return null;
    }

    const result = await createServicePackage({
      variables: {
        vendorId,
        title: serviceTitle.trim(),
        description: description.trim(),
        // Major units typed by the seller -> integer minor units, converted exactly once, here.
        basePrice: Math.round(basePrice * 100),
        currency,
        estimatedDuration: parseEstimatedDuration(),
        benefits:
          pricingMode === 'multiple'
            ? packages.filter((pkg) => pkg.features.trim()).map((pkg) => `${pkg.name}: ${pkg.features}`)
            : [],
      },
    });

    const outcome = readMutationOutcome(result, (d) => d.createServicePackage);
    if (!outcome.ok) {
      toast.error(tRoot(refusalMessageKey(outcome.message, 'vendors.errors')));
      return null;
    }

    return result.data?.createServicePackage ?? null;
  };

  const createMilestonesForPackage = async (packageId: string) => {
    if (pricingMode === 'multiple') {
      const activePackages = packages.filter((pkg) => parseMajor(pkg.price) > 0);
      const total = activePackages.reduce((sum, pkg) => sum + (parseMajor(pkg.price) || 0), 0) || 1;
      let allocated = 0;

      for (let index = 0; index < activePackages.length; index += 1) {
        const pkg = activePackages[index];
        const isLast = index === activePackages.length - 1;
        const rawPercent = ((parseMajor(pkg.price) || 0) / total) * 100;
        const percent = isLast ? Number((100 - allocated).toFixed(2)) : Number(rawPercent.toFixed(2));
        allocated += percent;
        await addMilestone({
          variables: {
            packageId,
            title: `${pkg.name} package`,
            description: pkg.features || `Deliverables for ${pkg.name}`,
            percentageOfTotal: percent,
            estimatedDays: Number.parseInt(pkg.duration.replace(/\D/g, ''), 10) || 7,
            deliverables: pkg.features ? [pkg.features] : [`${pkg.name} deliverable`],
            order: index + 1,
          },
        });
      }
      return;
    }

    await addMilestone({
      variables: {
        packageId,
        title: 'Delivery',
        description: description || 'Service delivery',
        percentageOfTotal: 100,
        estimatedDays: parseEstimatedDuration(),
        deliverables: [serviceTitle || 'Service deliverable'],
        order: 1,
      },
    });
  };

  const busy = vendorLoading || creatingPackage;

  const runDraft = async (after: () => void) => {
    try {
      const packageId = await createDraftServicePackage();
      if (!packageId) return;
      after();
    } catch (error) {
      handleVendorError({
        error,
        locale,
        router,
        openKycModal: () => setIsKycModalOpen(true),
      });
    }
  };

  const handlePublish = async () => {
    try {
      const packageId = await createDraftServicePackage();
      if (!packageId) return;
      await createMilestonesForPackage(packageId);
      const publishResult = await publishServicePackage({ variables: { packageId } });
      const publishOutcome = readMutationOutcome(publishResult, (d) => d.publishServicePackage);
      if (!publishOutcome.ok) {
        toast.error(tRoot(refusalMessageKey(publishOutcome.message, 'vendors.errors')));
        return;
      }
      toast.success(tForm('servicePackagePublished'));
    } catch (error) {
      handleVendorError({
        error,
        locale,
        router,
        openKycModal: () => setIsKycModalOpen(true),
      });
    }
  };

  const pricingOptionClass = (active: boolean) =>
    cn(
      'w-full rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand',
      active ? 'border-border-brand bg-surface-brand-light/40' : 'border-border-subtle hover:bg-surface-subtle',
    );

  const currencyChip = (
    <span className="inline-flex min-h-11 items-center rounded-xl border border-border-subtle bg-surface-subtle px-3 text-sm font-medium text-text-primary">
      {currency}
    </span>
  );

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <VendorScreenHeading
        back={<BackLink href="/vendors/services" label={tForm('backToServices')} />}
        title={t('addNewService')}
        subtitle={tForm('step', { current: currentStep, total: 2 })}
      />

      {currentStep === 1 && (
        <>
          <FormSection title={tForm('serviceDetails')} description={tForm('serviceDetailsDescription')}>
            <Field id="service-title" label={tForm('serviceTitle')} error={errors.title}>
              <input
                id="service-title"
                type="text"
                value={serviceTitle}
                maxLength={200}
                onChange={(e) => {
                  setServiceTitle(e.target.value);
                  setErrors((prev) => ({ ...prev, title: undefined }));
                }}
                placeholder={tForm('serviceTitlePlaceholder')}
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? 'service-title-error' : undefined}
                className={VENDOR_INPUT}
              />
            </Field>

            <Field id="service-category" label={tForm('serviceCategory')}>
              <select
                id="service-category"
                value={serviceCategory}
                onChange={(e) => setServiceCategory(e.target.value)}
                className={cn(VENDOR_INPUT, !serviceCategory && 'text-text-secondary')}
              >
                <option value="">{tForm('serviceCategoryPlaceholder')}</option>
                <option>{tForm('webDevelopment')}</option>
                <option>{tForm('graphicDesign')}</option>
                <option>{tForm('digitalMarketing')}</option>
                <option>{tForm('writingTranslation')}</option>
              </select>
            </Field>

            <Field id="service-description" label={tForm('description')} error={errors.description}>
              <textarea
                id="service-description"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setErrors((prev) => ({ ...prev, description: undefined }));
                }}
                placeholder={tForm('descriptionPlaceholder')}
                rows={6}
                aria-invalid={Boolean(errors.description)}
                aria-describedby={errors.description ? 'service-description-error' : undefined}
                className={cn(VENDOR_INPUT, 'resize-none')}
              />
            </Field>

            <div>
              <input type="file" id="image-upload" accept="image/*" onChange={handleImageUpload} className="sr-only peer" />
              <label
                htmlFor="image-upload"
                className="inline-flex size-28 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border-subtle text-text-secondary transition-colors hover:bg-surface-subtle peer-focus-visible:ring-2 peer-focus-visible:ring-text-brand"
              >
                {imagePreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imagePreview} alt={tForm('preview')} className="size-full rounded-[10px] object-cover" />
                ) : (
                  <>
                    <Plus className="mb-1 size-6 text-text-brand" aria-hidden="true" />
                    <span className="px-2 text-center text-xs font-medium text-text-brand">{tForm('addImageOfService')}</span>
                  </>
                )}
              </label>
            </div>
          </FormSection>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => runDraft(() => toast.success(tForm('savedAsDraft')))}
              disabled={busy}
              className={VENDOR_BTN_SECONDARY}
            >
              {tForm('saveToDraft')}
            </button>
            <button type="button" onClick={() => setCurrentStep(2)} className={cn(VENDOR_BTN_PRIMARY, 'w-full sm:w-auto')}>
              {tForm('saveAndContinue')}
            </button>
          </div>
        </>
      )}

      {currentStep === 2 && (
        <>
          <FormSection title={tForm('pricing')} description={tForm('pricingDescription')}>
            <div className="max-w-xs">
              <Field id="service-currency" label={tForm('currency')}>
                <select id="service-currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className={VENDOR_INPUT}>
                  {currencies.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            {errors.price ? (
              <p role="alert" className="text-sm text-text-danger">
                {errors.price}
              </p>
            ) : null}

            <div role="radiogroup" aria-label={tForm('pricing')} className="space-y-3">
              <div className={pricingOptionClass(pricingMode === 'single')}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={pricingMode === 'single'}
                  onClick={() => setPricingMode('single')}
                  className="block w-full rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
                >
                  <span className="block font-semibold text-text-primary">{tForm('singlePricing')}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-text-secondary">{tForm('singlePricingDescription')}</span>
                </button>

                {pricingMode === 'single' && (
                  <div className="mt-4 space-y-4 border-t border-border-subtle pt-4">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <Field id="single-price" label={tForm('price')}>
                        <div className="flex items-center gap-2">
                          {currencyChip}
                          <input
                            id="single-price"
                            type="text"
                            inputMode="decimal"
                            value={singlePrice}
                            onChange={(e) => {
                              setSinglePrice(e.target.value);
                              setErrors((prev) => ({ ...prev, price: undefined }));
                            }}
                            className={cn(VENDOR_INPUT, 'min-w-0 flex-1')}
                          />
                        </div>
                      </Field>
                      <Field id="billing-type" label={tForm('billingType')}>
                        <select
                          id="billing-type"
                          value={billingType}
                          onChange={(e) => setBillingType(e.target.value)}
                          className={cn(VENDOR_INPUT, !billingType && 'text-text-secondary')}
                        >
                          <option value="">{tForm('billingTypePlaceholder')}</option>
                          <option>{tForm('perHour')}</option>
                          <option>{tForm('perSession')}</option>
                          <option>{tForm('perProject')}</option>
                        </select>
                      </Field>
                    </div>
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-text-primary">
                      <input type="checkbox" checked={addExtras} onChange={(e) => setAddExtras(e.target.checked)} className="size-4" />
                      {tForm('addExtras')}
                    </label>
                  </div>
                )}
              </div>

              <div className={pricingOptionClass(pricingMode === 'multiple')}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={pricingMode === 'multiple'}
                  onClick={() => setPricingMode('multiple')}
                  className="block w-full rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
                >
                  <span className="block font-semibold text-text-primary">{tForm('multiplePackagePricing')}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-text-secondary">{tForm('multiplePackagePricingDescription')}</span>
                </button>

                {pricingMode === 'multiple' && (
                  <div className="mt-4 space-y-4 border-t border-border-subtle pt-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      {packages.map((pkg) => (
                        <div key={pkg.id} className="min-w-0 space-y-3 rounded-xl border border-border-subtle bg-surface-default p-4">
                          <h3 className="break-words font-semibold text-text-primary">{pkg.name}</h3>

                          <Field id={`${pkg.id}-price`} label={tForm('price')}>
                            <div className="flex items-center gap-2">
                              {currencyChip}
                              <input
                                id={`${pkg.id}-price`}
                                type="text"
                                inputMode="decimal"
                                value={pkg.price}
                                onChange={(e) => {
                                  updatePackage(pkg.id, 'price', e.target.value);
                                  setErrors((prev) => ({ ...prev, price: undefined }));
                                }}
                                className={cn(VENDOR_INPUT, 'min-w-0 flex-1')}
                              />
                            </div>
                          </Field>

                          <Field id={`${pkg.id}-features`} label={tForm('featuresIncluded')}>
                            <textarea
                              id={`${pkg.id}-features`}
                              value={pkg.features}
                              onChange={(e) => updatePackage(pkg.id, 'features', e.target.value)}
                              placeholder={tForm('featuresPlaceholder')}
                              rows={3}
                              className={cn(VENDOR_INPUT, 'resize-none')}
                            />
                          </Field>

                          <Field id={`${pkg.id}-duration`} label={tForm('duration')}>
                            <input
                              id={`${pkg.id}-duration`}
                              type="text"
                              value={pkg.duration}
                              onChange={(e) => updatePackage(pkg.id, 'duration', e.target.value)}
                              placeholder={tForm('durationPlaceholder')}
                              className={VENDOR_INPUT}
                            />
                          </Field>

                          <div role="group" aria-labelledby={`${pkg.id}-revisions`}>
                            <span id={`${pkg.id}-revisions`} className="mb-1.5 block text-sm font-medium text-text-primary">
                              {tForm('maxRevisions')}
                            </span>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => updatePackage(pkg.id, 'revisions', Math.max(0, pkg.revisions - 1))}
                                className="grid size-11 place-items-center rounded-full border border-border-subtle hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
                                aria-label={tCommon('decreaseRevisions')}
                              >
                                <Minus className="size-4 text-text-secondary" aria-hidden="true" />
                              </button>
                              <span className="min-w-6 text-center text-sm font-medium text-text-primary">{pkg.revisions}</span>
                              <button
                                type="button"
                                onClick={() => updatePackage(pkg.id, 'revisions', pkg.revisions + 1)}
                                className="grid size-11 place-items-center rounded-full border border-border-subtle hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
                                aria-label={tCommon('increaseRevisions')}
                              >
                                <Plus className="size-4 text-text-secondary" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-text-primary">
                      <input type="checkbox" checked={addExtras} onChange={(e) => setAddExtras(e.target.checked)} className="size-4" />
                      {tForm('addExtras')}
                    </label>
                  </div>
                )}
              </div>
            </div>
          </FormSection>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row">
              <button type="button" onClick={() => setCurrentStep(1)} className={VENDOR_BTN_SECONDARY}>
                {tForm('back')}
              </button>
              <button
                type="button"
                onClick={() =>
                  runDraft(() => {
                    toast.success(tForm('savedAsDraft'));
                    setCurrentStep(1);
                  })
                }
                disabled={busy}
                className={VENDOR_BTN_SECONDARY}
              >
                {tForm('saveToDraft')}
              </button>
              <button
                type="button"
                onClick={() =>
                  runDraft(() => {
                    toast.success(tForm('savedReadyAnother'));
                    setServiceTitle('');
                    setServiceCategory('');
                    setDescription('');
                    setSinglePrice('0.00');
                    setCurrency('GHS');
                    setBillingType('');
                  })
                }
                disabled={busy}
                className={VENDOR_BTN_SECONDARY}
              >
                {tForm('saveAndAddAnother')}
              </button>
            </div>
            <button
              type="button"
              onClick={handlePublish}
              disabled={busy || publishingPackage}
              className={cn(VENDOR_BTN_PRIMARY, 'w-full sm:w-auto')}
            >
              {tForm('saveAndPreview')}
            </button>
          </div>
        </>
      )}

      <VendorKycRequiredModal open={isKycModalOpen} onClose={() => setIsKycModalOpen(false)} />
    </div>
  );
};

export default AddServiceFlow;
