import type { ReactNode } from 'react';

import { VENDOR_CARD, VENDOR_CARD_PAD, VENDOR_SECTION_TITLE } from '@/components/vendors/shell';
import { cn } from '@/lib/utils';

/** A titled panel inside a vendor form. */
export function FormSection({ title, description, children, className }: { title: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn(VENDOR_CARD, VENDOR_CARD_PAD, 'space-y-4', className)}>
      <div>
        <h2 className={VENDOR_SECTION_TITLE}>{title}</h2>
        {description ? <p className="mt-1 text-sm text-text-secondary">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Label + control + error text, tied together for assistive tech. */
export function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-text-primary">
        {label}
      </label>
      {children}
      {hint && !error ? <p className="mt-1 text-xs text-text-secondary">{hint}</p> : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
