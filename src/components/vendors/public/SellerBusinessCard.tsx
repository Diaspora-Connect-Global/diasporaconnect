'use client';

import { useQuery } from '@apollo/client/react';
import { useLocale, useTranslations } from 'next-intl';
import { BadgeCheck, Globe, Mail, MapPin, Phone, Store, UserRound } from 'lucide-react';

import { SectionCard } from '@/components/marketplace/DetailParts';
import { countryName } from '@/lib/countryName';
import { Link } from '@/i18n/navigation';
import { profileUrl } from '@/lib/profileUrl';
import { GET_VENDOR_PUBLIC_DETAILS, type VendorAddress, type VendorOwnerPublic, type VendorVerifiedCheck } from '@/services/gql/vendorVerification';

import { isHttpUrl, normalizePhone } from '../business/validation';

interface PublicVendor {
  id: string;
  displayName: string;
  description: string | null;
  logoUrl: string | null;
  businessEmail: string | null;
  businessPhone: string | null;
  website: string | null;
  address: VendorAddress | null;
  owner: VendorOwnerPublic | null;
  verifiedChecks: VendorVerifiedCheck[] | null;
}

const CHECK_KEY: Record<VendorVerifiedCheck, string> = {
  ID_VERIFIED: 'idVerified',
  ADDRESS_VERIFIED: 'addressVerified',
  REGISTERED_BUSINESS: 'registeredBusiness',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const E164 = /^\+[1-9]\d{6,14}$/;
const LINK = 'inline-flex min-h-11 max-w-full items-center gap-2 break-all rounded text-sm font-medium text-text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand sm:min-h-0';

/**
 * The seller's public business details on a product or service page: name,
 * logo, bio, website, email, phone and address, exactly what the vendor chose
 * to publish. `vendorId` is the listing's vendor handle (never shown). If the
 * read fails or the vendor published nothing extra, nothing is drawn.
 */
export function SellerBusinessCard({ vendorId }: { vendorId?: string }) {
  const t = useTranslations('vendors.publicCard');
  const locale = useLocale();
  const valid = !!vendorId && UUID.test(vendorId);
  const { data } = useQuery<{ getVendor: PublicVendor | null }>(GET_VENDOR_PUBLIC_DETAILS, {
    variables: { vendorId },
    skip: !valid,
    context: { silentErrors: true },
  });
  const v = data?.getVendor;
  if (!v) return null;

  const email = v.businessEmail && EMAIL.test(v.businessEmail) ? v.businessEmail : null;
  const phoneRaw = v.businessPhone ? normalizePhone(v.businessPhone) : '';
  const phone = E164.test(phoneRaw) ? phoneRaw : null;
  const website = v.website && isHttpUrl(v.website) ? v.website : null;
  const a = v.address;
  const addressLines = a
    ? [a.line1, a.line2, [a.postalCode, a.city].filter(Boolean).join(' '), a.region, a.country ? countryName(a.country, locale) : null].filter((x): x is string => !!x && !!x.trim())
    : [];
  const bio = v.description?.trim();
  const checks = (v.verifiedChecks ?? []).filter((c) => c in CHECK_KEY);
  const owner = v.owner && v.owner.displayName?.trim() ? v.owner : null;
  if (!bio && !email && !phone && !website && addressLines.length === 0 && checks.length === 0 && !owner) return null;
  const logo = v.logoUrl && v.logoUrl.startsWith('https://') ? v.logoUrl : null;

  return (
    <SectionCard id="mp-seller" title={t('title')}>
      <div data-testid="seller-business-card" className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-border-subtle bg-surface-subtle text-text-secondary">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <Store className="size-6" aria-hidden />
            )}
          </span>
          <p className="min-w-0 break-words text-base font-semibold text-text-primary">{v.displayName}</p>
        </div>
        {owner && (
          <p data-testid="seller-owner" className="flex flex-wrap items-center gap-1.5 text-sm text-text-secondary">
            <UserRound className="size-4 shrink-0" aria-hidden />
            {t('runBy')}{' '}
            {owner.username?.trim() ? (
              <Link href={profileUrl({ username: owner.username })} prefetch={false} className="font-semibold text-text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand">
                {owner.displayName}
              </Link>
            ) : (
              <span className="font-semibold text-text-primary">{owner.displayName}</span>
            )}
          </p>
        )}
        {checks.length > 0 && (
          <ul aria-label={t('checksLabel')} data-testid="seller-checks" className="flex flex-wrap gap-2">
            {checks.map((c) => (
              <li key={c} className="inline-flex items-center gap-1 rounded-full bg-surface-success px-2.5 py-0.5 text-xs font-semibold text-text-success">
                <BadgeCheck className="size-3.5" aria-hidden />
                {t(`checks.${CHECK_KEY[c]}`)}
              </li>
            ))}
          </ul>
        )}
        {bio && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-text-primary">{bio}</p>}
        <ul className="space-y-1">
          {website && (
            <li>
              <a href={website} target="_blank" rel="noopener noreferrer nofollow" className={LINK}>
                <Globe className="size-4 shrink-0" aria-hidden />
                {website.replace(/^https?:\/\//i, '')}
                <span className="sr-only"> {t('opensNewTab')}</span>
              </a>
            </li>
          )}
          {email && (
            <li>
              <a href={`mailto:${email}`} className={LINK}>
                <Mail className="size-4 shrink-0" aria-hidden />
                {email}
              </a>
            </li>
          )}
          {phone && (
            <li>
              <a href={`tel:${phone}`} className={LINK}>
                <Phone className="size-4 shrink-0" aria-hidden />
                {phone}
              </a>
            </li>
          )}
          {addressLines.length > 0 && (
            <li className="flex items-start gap-2 text-sm text-text-primary">
              <MapPin className="mt-0.5 size-4 shrink-0 text-text-secondary" aria-hidden />
              <span className="min-w-0 break-words">{addressLines.join(', ')}</span>
            </li>
          )}
        </ul>
      </div>
    </SectionCard>
  );
}
