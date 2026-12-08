'use client';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

import { User, ConversationType } from '@/types/chat';
import { ButtonType1, ButtonType2 } from '@/components/custom/button';
import { useTranslations } from 'next-intl';

interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedUsers: User[];
  onConfirm?: (mode: ConversationType, groupName?: string) => void;
  /** True while the chosen action runs: both choices are disabled. */
  busy?: boolean;
}

/**
 * New Message with several people selected: start one group chat with all of
 * them, or a separate one-to-one chat with each. A compact dialog (it used to
 * stretch to the full screen width on desktop, and neither button did anything).
 */
export function ConfirmationModal({
  isOpen,
  onClose,
  selectedUsers,
  onConfirm,
  busy = false,
}: ConfirmationModalProps) {
  const t = useTranslations('chat.conversation');

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="flex w-[90vw] max-w-md flex-col gap-4">
        <DialogHeader>
          <DialogTitle>{t('chooseHowToMessage')}</DialogTitle>
        </DialogHeader>

        <p className="text-sm text-text-primary sm:text-base">
          {t('selectedContacts', { count: selectedUsers.length })}
        </p>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle pt-4">
          <ButtonType2
            type="button"
            className="px-4 py-2"
            disabled={busy}
            onClick={() => onConfirm?.('direct')}
          >
            {t('sendIndividually')}
          </ButtonType2>
          <ButtonType1
            type="button"
            className="px-4"
            disabled={busy}
            onClick={() => onConfirm?.('group')}
          >
            {t('createGroup')}
          </ButtonType1>
        </div>
      </DialogContent>
    </Dialog>
  );
}
