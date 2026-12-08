'use client';

import { useTranslations } from 'next-intl';
import { CircleCheck, Landmark, Users, type LucideIcon } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { saveRedirectUrl } from '@/lib/authRedirect';

const STEPS = ['account', 'apply', 'review'] as const;
const NEEDS = ['basics', 'description', 'role', 'optional'] as const;
const KINDS: ReadonlyArray<{ key: 'COMMUNITY' | 'ASSOCIATION'; Icon: LucideIcon }> = [
  { key: 'COMMUNITY', Icon: Users },
  { key: 'ASSOCIATION', Icon: Landmark },
];

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand focus-visible:ring-offset-2';

/**
 * `/apply` for signed-out visitors: what applying involves, then sign in or create an account.
 * Both buttons remember `/apply` (a fixed path, never read from the URL), so people come straight back.
 */
export function ApplyIntro() {
  const t = useTranslations('orgApply');
  const remember = () => saveRedirectUrl('/apply');

  // `onBrand`: the closing band sits on the brand colour, so its buttons invert. Elsewhere the outline
  // button turns white in dark mode: brand teal on the dark background is too faint (about 2.9:1).
  const actions = (onBrand: boolean) => (
    <div className="flex flex-col gap-3 sm:flex-row">
      <Link
        href="/signup"
        onClick={remember}
        className={`rounded-full px-6 py-3 text-center text-base font-semibold transition-opacity hover:opacity-90 ${focusRing} ${
          onBrand ? 'bg-white text-text-brand focus-visible:ring-white focus-visible:ring-offset-text-brand' : 'bg-surface-brand text-white'
        }`}
      >
        {t('intro.createAccount')}
      </Link>
      <Link
        href="/signin"
        onClick={remember}
        className={`rounded-full border px-6 py-3 text-center text-base font-semibold transition-colors ${focusRing} ${
          onBrand
            ? 'border-white text-white hover:bg-white/10 focus-visible:ring-white focus-visible:ring-offset-text-brand'
            : 'border-text-brand text-text-brand hover:bg-surface-brand-subtle dark:border-white dark:text-white dark:hover:bg-white/10'
        }`}
      >
        {t('intro.signIn')}
      </Link>
    </div>
  );

  return (
    <div className="space-y-10 break-words md:space-y-12" data-testid="org-apply-intro">
      <section aria-labelledby="org-intro-title" className="space-y-5">
        <p className="inline-flex rounded-full bg-surface-brand-subtle px-3 py-1 text-sm font-semibold text-text-brand">{t('intro.eyebrow')}</p>
        <h1 id="org-intro-title" className="text-3xl font-bold leading-tight text-text-primary hyphens-auto md:text-4xl">{t('intro.title')}</h1>
        <p className="text-base text-text-secondary md:text-lg">{t('intro.lede')}</p>
        {actions(false)}
        <p className="text-sm text-text-secondary">{t('intro.comeBack')}</p>
      </section>

      <section aria-labelledby="org-intro-kinds" className="space-y-4">
        <div className="space-y-1">
          <h2 id="org-intro-kinds" className="text-xl font-bold text-text-primary">{t('intro.kindsTitle')}</h2>
          <p className="text-sm text-text-secondary">{t('intro.kindsNote')}</p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2">
          {KINDS.map(({ key, Icon }) => (
            <li key={key} className="flex gap-4 rounded-2xl border border-border-subtle bg-surface-default p-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-brand-subtle text-text-brand" aria-hidden>
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 space-y-1">
                <span className="block text-base font-semibold text-text-primary">{t(`kind.${key}.label`)}</span>
                <span className="block text-sm text-text-secondary">{t(`kind.${key}.hint`)}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="org-intro-steps" className="space-y-4">
        <h2 id="org-intro-steps" className="text-xl font-bold text-text-primary">{t('intro.stepsTitle')}</h2>
        <ol className="space-y-5">
          {STEPS.map((step, i) => (
            <li key={step} className="flex gap-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-brand text-sm font-bold text-white" aria-hidden>
                {i + 1}
              </span>
              <span className="min-w-0 space-y-1 pt-1">
                <span className="block text-base font-semibold text-text-primary">{t(`intro.steps.${step}.title`)}</span>
                <span className="block text-sm text-text-secondary">{t(`intro.steps.${step}.body`)}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="org-intro-need" className="space-y-4 rounded-2xl border border-border-subtle p-5">
        <h2 id="org-intro-need" className="text-xl font-bold text-text-primary">{t('intro.needTitle')}</h2>
        <ul className="space-y-3">
          {NEEDS.map((need) => (
            <li key={need} className="flex gap-3 text-sm text-text-primary">
              <CircleCheck className="mt-0.5 size-5 shrink-0 text-text-brand dark:text-text-primary" aria-hidden />
              <span className="min-w-0">{t(`intro.need.${need}`)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="org-intro-ready" className="space-y-4 rounded-2xl bg-surface-brand p-5 text-white md:p-6" data-testid="org-signin-prompt">
        <div className="space-y-1">
          <h2 id="org-intro-ready" className="text-xl font-bold">{t('intro.readyTitle')}</h2>
          <p className="text-base text-white/90">{t('intro.readyBody')}</p>
        </div>
        {actions(true)}
      </section>
    </div>
  );
}
