'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ButtonType2, ButtonType3 } from '@/components/custom/button';
import { taxonomyOptions, useTaxonomyLabels } from '@/lib/profileTaxonomy';
import { useProfileTaxonomy } from '@/services/gql/peopleDirectory';

interface SectorEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** A sector code, or '' to clear the sector. */
  onSave: (sector: string) => Promise<void>;
  /** The saved value: a code, or legacy free text from before the fixed list. */
  initialData?: string | null;
}

/**
 * Pick the profile's sector from the fixed list (codes from user-service via
 * `profileTaxonomy`; labels from `profileTaxonomy.ts`). Optional: "No sector"
 * clears it. A legacy free-text value is not on the list, so it starts as
 * "no selection" and only changes if the person picks something.
 */
export function SectorEditModal({ isOpen, onClose, onSave, initialData }: SectorEditModalProps) {
  const t = useTranslations('profile.personalDetails');
  const labels = useTaxonomyLabels();
  const taxonomy = useProfileTaxonomy({ skip: !isOpen });
  const options = useMemo(
    () => taxonomyOptions(taxonomy.sectors, labels.sector, labels.locale),
    [taxonomy.sectors, labels.sector, labels.locale],
  );
  const initialCode = initialData && taxonomy.sectors.includes(initialData) ? initialData : '';
  const [value, setValue] = useState(initialCode);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (isOpen) setValue(initialCode);
  }, [isOpen, initialCode]);

  // A legacy free-text sector can only be replaced or cleared, so "No sector" is a change then.
  const hasLegacyValue = !!initialData && !initialCode;
  const unchanged = value === initialCode && !hasLegacyValue;

  const handleSave = async () => {
    setIsLoading(true);
    try {
      await onSave(value);
      onClose();
    } catch (err) {
      console.error('Failed to save sector:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="flex max-h-[80vh] w-[90vw] max-w-lg flex-col" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{t('sector')}</DialogTitle>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col space-y-2">
          <label htmlFor="profile-sector" className="text-sm font-medium text-text-primary">
            {t('sectorPlaceholder')}
          </label>
          {/* 16px on phones: iOS Safari zooms the page into smaller fields. */}
          <select
            id="profile-sector"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            disabled={options.length === 0}
            aria-describedby="profile-sector-hint"
            className="h-12 w-full rounded-lg border border-border-subtle bg-surface-default px-3 text-base text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-brand disabled:opacity-60 md:text-sm"
          >
            <option value="">{t('sectorNone')}</option>
            {options.map((o) => (
              <option key={o.code} value={o.code}>
                {o.label}
              </option>
            ))}
          </select>
          <p id="profile-sector-hint" className="text-xs text-text-secondary">
            {taxonomy.error && options.length === 0 ? t('sectorUnavailable') : t('sectorHint')}
          </p>
        </div>

        <div className="flex flex-shrink-0 items-center justify-end space-x-3 border-t border-border-subtle pt-4">
          <ButtonType3 onClick={onClose} size="lg" disabled={isLoading}>
            {t('cancel')}
          </ButtonType3>
          <ButtonType2 onClick={handleSave} size="lg" disabled={isLoading || unchanged || options.length === 0}>
            {isLoading ? t('saving') : t('save')}
          </ButtonType2>
        </div>
      </DialogContent>
    </Dialog>
  );
}
