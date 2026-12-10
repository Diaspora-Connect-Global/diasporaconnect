import type { ReactNode } from 'react';
import { ExternalLink as ExternalLinkIcon } from 'lucide-react';

import { VENDOR_LINK } from '@/components/vendors/shell';

/**
 * A link to somebody else's site: opens in a new tab with `noopener noreferrer nofollow` and
 * shows the host, so the vendor sees where it goes. Only an https URL is ever made clickable;
 * anything else is shown as plain text.
 */
export function ExternalLink({ url, host, children }: { url: string; host?: string | null; children: ReactNode }) {
  const safe = /^https:\/\//i.test(url);
  if (!safe) return <span className="break-words text-text-primary">{children}</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow" className={`${VENDOR_LINK} min-h-11 max-w-full break-words`}>
      <span className="min-w-0 break-words">{children}</span>
      {host ? <span className="shrink-0 font-normal text-text-secondary">({host})</span> : null}
      <ExternalLinkIcon className="size-3.5 shrink-0" aria-hidden="true" />
    </a>
  );
}
