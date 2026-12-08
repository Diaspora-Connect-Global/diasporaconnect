'use client';

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { VENDOR_BTN_DANGER, VENDOR_BTN_SECONDARY } from '@/components/vendors/shell';

export interface ConfirmDeleteDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** In-app replacement for window.confirm (which blocks the whole app). */
export function ConfirmDeleteDialog({ open, title, description, confirmLabel, cancelLabel, busy, onConfirm, onCancel }: ConfirmDeleteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => (!next && !busy ? onCancel() : undefined)}>
      <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="break-words">{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <button type="button" className={VENDOR_BTN_SECONDARY} onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button type="button" className={VENDOR_BTN_DANGER} onClick={onConfirm} disabled={busy}>
            {confirmLabel}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
