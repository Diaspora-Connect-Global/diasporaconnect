'use client';

import type { ReactNode } from 'react';

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { VENDOR_BTN_DANGER, VENDOR_BTN_PRIMARY, VENDOR_BTN_SECONDARY } from '@/components/vendors/shell';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  busy?: boolean;
  /** Disables the confirm button (e.g. a required reason is still empty). */
  confirmDisabled?: boolean;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

/**
 * A modal with a real title and description (Radix traps focus, restores it on close and
 * closes on Escape). Used for launch, void, reject, refund and the other irreversible steps.
 */
export function ConfirmDialog({ open, title, description, confirmLabel, cancelLabel, busy, confirmDisabled, danger, onConfirm, onCancel, children }: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => (!next && !busy ? onCancel() : undefined)}>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="break-words">{description}</DialogDescription>
        </DialogHeader>
        {children}
        <DialogFooter className="gap-2">
          <button type="button" className={VENDOR_BTN_SECONDARY} onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button type="button" className={danger ? VENDOR_BTN_DANGER : VENDOR_BTN_PRIMARY} onClick={onConfirm} disabled={busy || confirmDisabled}>
            {confirmLabel}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
