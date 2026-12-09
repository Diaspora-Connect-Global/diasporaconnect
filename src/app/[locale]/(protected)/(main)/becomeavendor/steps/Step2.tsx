/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react';
import { useTranslations } from 'next-intl';
import { Info, ShieldCheck } from 'lucide-react';
import { StepFrame } from '@/components/vendor-onboarding/StepFrame';

interface Step2Props {
    data?: any;
    updateData: (data: Partial<any>) => void;
    nextStep: () => void;
    prevStep: () => void;
    onSubmit?: () => void;
    isSubmitting?: boolean;
}

/**
 * The last step creates the account and then sends the vendor to the
 * verification page, where the documents are really uploaded and reviewed.
 * Nothing is uploaded here: this step only says which documents will be asked for.
 */
export const Step2: React.FC<Step2Props> = ({ data, nextStep, prevStep, onSubmit, isSubmitting = false }) => {
    const t = useTranslations('vendorOnboarding.documents');
    const registered = data?.registered === 'yes';

    return (
        <StepFrame
            id="vendor-documents-title"
            number={3}
            title={t('title')}
            subtitle={t('subtitle')}
            isNextDisabled={isSubmitting}
            nextText={t('create')}
            onNext={() => {
                if (onSubmit) {
                    onSubmit();
                    return;
                }
                nextStep();
            }}
            onBack={() => prevStep()}
        >
            <div className="space-y-3">
                <p className="flex items-start gap-2 text-sm text-text-primary">
                    <ShieldCheck className="mt-0.5 size-5 shrink-0 text-text-brand" aria-hidden />
                    <span>{t('next')}</span>
                </p>
                <ul className="list-disc space-y-1 ps-9 text-sm text-text-primary" data-testid="vendor-doc-list">
                    <li>{t('list.governmentId')}</li>
                    <li>{t('list.proofOfAddress')}</li>
                    <li>{t('list.taxId')}</li>
                    <li>{registered ? t('list.businessRegistrationRequired') : t('list.businessRegistrationOptional')}</li>
                </ul>
            </div>

            <div className="flex items-start gap-2 rounded-xl bg-surface-info p-3 text-sm text-text-info">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                <ul className="space-y-1">
                    <li>{t('noteFiles')}</li>
                    <li>{t('notePrivate')}</li>
                    <li>{t('noteOwner')}</li>
                </ul>
            </div>
        </StepFrame>
    );
};
