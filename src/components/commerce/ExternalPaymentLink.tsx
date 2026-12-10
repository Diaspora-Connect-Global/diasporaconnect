'use client';

import { ExternalLink, FileText, Link2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { money } from './format';

export interface ExternalLinkData {
  url: string;
  label: string;
  host: string;
  kind?: string | null;
  amount_minor?: number | null;
  currency?: string | null;
}

/**
 * A seller-supplied payment or invoice link. It leaves DiaspoPlug, so it opens in a new tab with
 * `noopener noreferrer nofollow`, always shows the destination host and an "external site" label,
 * and is only ever a link when it is https (anything else is shown as plain text).
 */
export function ExternalPaymentLink({ link }: { link: ExternalLinkData }) {
  const t = useTranslations('commerceBuyer.link');
  const locale = useLocale();
  const safe = /^https:\/\//i.test(link.url);
  const isInvoice = String(link.kind ?? '').toUpperCase() === 'INVOICE';
  const Icon = isInvoice ? FileText : Link2;
  const amount = link.amount_minor ? money(link.amount_minor, link.currency, locale) : null;

  const body = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-brand-subtle text-text-brand">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-semibold text-text-primary [overflow-wrap:anywhere]">{link.label}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-text-secondary">
          <span className="break-all">{link.host}</span>
          <span className="rounded-full bg-surface-warning px-2 py-0.5 font-medium text-text-warning">{t('external')}</span>
          <span>{isInvoice ? t('invoice') : t('payment')}</span>
          {amount && <span className="font-medium text-text-primary">{amount}</span>}
        </span>
      </span>
      {safe && <ExternalLink className="size-4 shrink-0 text-text-brand" aria-hidden />}
    </>
  );

  const shell = 'flex min-h-11 items-center gap-3 rounded-xl border border-border-subtle bg-surface-default p-3';
  if (!safe) return <div className={shell}>{body}</div>;
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      aria-label={t('openAria', { label: link.label, host: link.host })}
      className={`${shell} transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand`}
    >
      {body}
    </a>
  );
}
