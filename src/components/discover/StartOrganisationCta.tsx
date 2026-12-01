import { ArrowRight, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

/** Discover entry point to the public community / association application. */
export function StartOrganisationCta() {
  const t = useTranslations('orgApply.cta');
  return (
    <section aria-labelledby="start-org-title" data-testid="start-org-cta" className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface-brand-subtle p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-brand text-white">
          <Users className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 id="start-org-title" className="text-base font-bold text-text-primary">{t('title')}</h2>
          <p className="text-sm text-text-secondary">{t('body')}</p>
        </div>
      </div>
      <Link href="/apply" className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-surface-brand px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand focus-visible:ring-offset-2">
        {t('button')}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}
