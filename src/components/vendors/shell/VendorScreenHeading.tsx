import type { ReactNode } from 'react';

export interface VendorScreenHeadingProps {
  /** The screen's one `h1`. */
  title: string;
  /** One line under it. */
  subtitle?: ReactNode;
  /** Controls on the right (a primary action, a filter). They wrap under the title on a phone. */
  actions?: ReactNode;
  /** Optional back link/button shown above the title (detail and form screens). */
  back?: ReactNode;
}

/**
 * The heading row every vendor screen opens with, in the redesign type scale
 * (same as the circle and wallet headings): one h1, one line under it, actions.
 */
export function VendorScreenHeading({ title, subtitle, actions, back }: VendorScreenHeadingProps) {
  return (
    <div className="flex flex-col gap-3">
      {back ? <div className="min-w-0">{back}</div> : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-bold leading-tight text-text-primary sm:text-3xl">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-text-secondary sm:text-base">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}
