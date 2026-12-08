import { cn } from '@/lib/utils';

export type CatalogStatus = 'PUBLISHED' | 'DRAFT' | 'ARCHIVED' | string;

const TONE: Record<string, string> = {
  PUBLISHED: 'bg-surface-success text-text-success',
  DRAFT: 'bg-surface-warning text-text-warning',
};

/** Small rounded status badge using the semantic tokens (never a bare colour). */
export function StatusPill({ status, label, className }: { status: CatalogStatus; label: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-medium',
        TONE[status] ?? 'bg-surface-subtle text-text-secondary',
        className,
      )}
    >
      {label}
    </span>
  );
}
