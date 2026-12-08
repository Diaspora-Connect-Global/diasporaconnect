'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ButtonType2, ButtonType3 } from '@/components/custom/button';
import { useTaxonomyLabels } from '@/lib/profileTaxonomy';
import { SectorPicker } from '@/components/taxonomy/SectorPicker';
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
 * Pick the profile's sector from the category list (area → sector, or search by
 * name; codes from user-service via `profileTaxonomy`). Optional: "No sector"
 * clears it. A legacy free-text value is not on the list, so it starts as
 * "no selection" and only changes if the person picks something.
 */
export function SectorEditModal({ isOpen, onClose, onSave, initialData }: SectorEditModalProps) {
  const t = useTranslations('profile.personalDetails');
  const tPicker = useTranslations('taxonomyPicker');
  const labels = useTaxonomyLabels();
  const taxonomy = useProfileTaxonomy({ skip: !isOpen });
  const canPick = taxonomy.sectors.length > 0 || taxonomy.index.areas.length > 0;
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

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-0.5">
          {canPick && <SectorPicker taxonomy={taxonomy} value={value} onChange={setValue} idPrefix="profile-sector" describedBy="profile-sector-hint" />}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-subtle px-3 py-2">
            <p className="min-w-0 flex-1 break-words text-sm text-text-primary" aria-live="polite">
              {value ? tPicker('selectedSector', { name: labels.sector(value) }) : tPicker('noSectorSelected')}
            </p>
            {value && (
              <button
                type="button"
                onClick={() => setValue('')}
                className="min-h-9 shrink-0 text-sm font-medium text-text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-brand"
              >
                {t('sectorNone')}
              </button>
            )}
          </div>
          <p id="profile-sector-hint" className="text-sm text-text-secondary">
            {taxonomy.error && !canPick ? t('sectorUnavailable') : t('sectorHint')}
          </p>
        </div>

        <div className="flex flex-shrink-0 items-center justify-end space-x-3 border-t border-border-subtle pt-4">
          <ButtonType3 onClick={onClose} size="lg" disabled={isLoading}>
            {t('cancel')}
          </ButtonType3>
          <ButtonType2 onClick={handleSave} size="lg" disabled={isLoading || unchanged || !canPick}>
            {isLoading ? t('saving') : t('save')}
          </ButtonType2>
        </div>
      </DialogContent>
    </Dialog>
  );
}
