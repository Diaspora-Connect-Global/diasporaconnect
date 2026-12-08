'use client';

import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { saveRedirectUrl } from '@/lib/authRedirect';

/**
 * Applying needs an account. Remember where to come back to (the app's own post-sign-in redirect), then
 * send people to sign in or sign up. `returnTo` is a fixed in-app path, never read from the URL.
 */
export function SignInPrompt({ returnTo }: { returnTo: '/apply' | '/apply/status' }) {
  const t = useTranslations('orgApply.signIn');
  const remember = () => saveRedirectUrl(returnTo === '/apply/status' ? `${returnTo}${window.location.search}` : returnTo);
  return (
    <section aria-labelledby="org-signin-title" className="space-y-4 rounded-2xl border border-border-subtle bg-surface-default p-5" data-testid="org-signin-prompt">
      <h1 id="org-signin-title" className="text-xl font-bold text-text-primary md:text-2xl">{t('title')}</h1>
      <p className="text-base text-text-secondary">{t('body')}</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/signin" onClick={remember} className="rounded-full bg-surface-brand px-6 py-3 text-base font-semibold text-white hover:opacity-90">{t('signIn')}</Link>
        <Link href="/signup" onClick={remember} className="rounded-full border border-text-brand px-6 py-3 text-base font-semibold text-text-brand hover:bg-surface-brand-subtle">{t('signUp')}</Link>
      </div>
    </section>
  );
}
