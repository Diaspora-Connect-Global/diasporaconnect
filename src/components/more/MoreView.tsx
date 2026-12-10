'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { CATEGORY_PHOTOS, REDESIGN_IMAGES } from '@/lib/redesignImages';
import { ICON_CHIP_CLASS, TONE_CLASS } from './MoreLinkCard';
import { MoreRail } from './MoreRail';
import { FEATURED_ICONS, PLACE_ICONS, START_ICONS, STUFF_ICONS } from './moreIcons';
import { EXPLORE_FEATURED, EXPLORE_PLACES, START_LINKS } from './moreLinks';
import { useYourStuff, type StuffRow } from './useYourStuff';

const SECTION_CLASS = 'rounded-2xl border border-border-subtle bg-surface-default p-4 sm:p-5';
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand';

function MoreHero() {
  const t = useTranslations('more.hero');
  const hero = REDESIGN_IMAGES.moreHero;

  return (
    <section
      aria-labelledby="more-title"
      className="relative overflow-hidden rounded-2xl border border-border-subtle bg-gradient-to-r from-surface-info via-surface-brand-subtle to-surface-default"
    >
      <div className="relative z-10 p-5 sm:max-w-[60%] sm:p-7">
        <h1 id="more-title" className="text-2xl font-bold leading-tight text-text-primary sm:text-3xl lg:text-[2rem]">
          {t('title')}
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">{t('subtitle')}</p>
      </div>

      {/* Photo: a strip under the text on phones; the right side, fading into
          the card, from `sm` up. Decorative, so no alt text. */}
      <div className="relative h-32 sm:absolute sm:inset-y-0 sm:right-0 sm:h-auto sm:w-[48%]">
        <Image
          src={hero.src}
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 40vw, (min-width: 640px) 48vw, 100vw"
          className="object-cover object-center [mask-image:linear-gradient(to_bottom,transparent,black_35%)] sm:[mask-image:linear-gradient(to_right,transparent,black_40%)]"
        />
        <p
          aria-hidden
          className="absolute left-[18%] top-4 hidden -rotate-6 font-serif text-lg italic leading-snug text-text-brand drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)] sm:block lg:text-xl"
        >
          {t('tagline')}
        </p>
      </div>
    </section>
  );
}

function SectionHeading({ id, title, subtitle }: { id: string; title: string; subtitle: string }) {
  return (
    <>
      <h2 id={id} className="text-lg font-bold text-text-primary sm:text-xl">
        {title}
      </h2>
      <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
    </>
  );
}

/** "Explore DiaspoPlug": always shown. The three big sections as photo cards, then the people places. */
function ExploreSection() {
  const t = useTranslations('more');

  return (
    <section aria-labelledby="more-explore" data-testid="more-section-explore" className={SECTION_CLASS}>
      <SectionHeading id="more-explore" title={t('explore.title')} subtitle={t('explore.subtitle')} />

      <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {EXPLORE_FEATURED.map((item) => {
          const Icon = FEATURED_ICONS[item.key];
          const photo = CATEGORY_PHOTOS[item.photo];
          return (
            <li key={item.key} className="min-w-0">
              <Link
                href={item.href}
                prefetch={false}
                data-testid={`more-featured-${item.key}`}
                className={`group flex h-full overflow-hidden rounded-xl border border-border-subtle bg-surface-default transition-[border-color,box-shadow] hover:border-border-brand hover:shadow-sm md:flex-col ${FOCUS}`}
              >
                {/* Phones: a thumbnail on the left. From `md`: a strip on top. Decorative. */}
                <span className="relative w-24 shrink-0 sm:w-36 md:h-32 md:w-full">
                  <Image src={photo.src} alt="" fill sizes="(min-width: 768px) 26vw, (min-width: 640px) 9rem, 6rem" className="object-cover" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col p-3 sm:p-4">
                  <span className="flex items-center gap-2">
                    {/* The photo already says what it is on a phone; the chip only joins it from `sm`. */}
                    <span className={`hidden size-8 shrink-0 place-items-center rounded-full sm:grid ${ICON_CHIP_CLASS}`}>
                      <Icon className="size-4" strokeWidth={1.75} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 text-base font-semibold text-text-primary [hyphens:auto]">{t(`featured.${item.key}.title`)}</span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-text-brand" aria-hidden />
                  </span>
                  <span className="mt-2 block text-sm leading-snug text-text-primary">{t(`featured.${item.key}.body`)}</span>
                  <span className="mt-1 block text-sm leading-snug text-muted-foreground">{t(`featured.${item.key}.note`)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {EXPLORE_PLACES.map((place) => {
          const Icon = PLACE_ICONS[place.key];
          return (
            <li key={place.key} className={`min-w-0 ${place.key === 'people' ? 'col-span-2 sm:col-span-1' : ''}`}>
              <Link
                href={place.href}
                prefetch={false}
                data-testid={`more-place-${place.key}`}
                className={`flex h-full flex-col gap-2 rounded-xl border border-border-subtle bg-surface-default p-3 transition-[border-color,box-shadow] hover:border-border-brand hover:shadow-sm sm:p-4 ${FOCUS}`}
              >
                <span className={`grid size-10 shrink-0 place-items-center rounded-full ${ICON_CHIP_CLASS}`}>
                  <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                </span>
                <span className="text-sm font-semibold text-text-primary">{t(`places.${place.key}.title`)}</span>
                <span className="text-sm leading-snug text-muted-foreground">{t(`places.${place.key}.subtitle`)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function StuffRowLink({ row }: { row: StuffRow }) {
  const t = useTranslations('more.stuff');
  const Icon = STUFF_ICONS[row.key];
  return (
    <Link
      href={row.href}
      prefetch={false}
      data-testid={`more-stuff-${row.key}`}
      className={`group flex h-full items-center gap-3 px-3 py-3 transition-colors hover:bg-surface-brand-subtle sm:rounded-xl sm:border sm:border-border-subtle sm:p-4 sm:hover:border-border-brand sm:hover:bg-surface-default sm:hover:shadow-sm ${FOCUS}`}
    >
      <span className={`grid size-10 shrink-0 place-items-center rounded-full ${ICON_CHIP_CLASS}`}>
        <Icon className="size-5" strokeWidth={1.75} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-text-primary">{t(`${row.key}.title`)}</span>
        {/* Event titles and shop names can be long: two lines at most, then an ellipsis. */}
        <span className="mt-0.5 line-clamp-2 break-words text-sm leading-snug text-muted-foreground">{row.detail}</span>
      </span>
      {row.pill && (
        <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${TONE_CLASS[row.pill.tone]}`}>
          {row.pill.text}
        </span>
      )}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-text-brand" aria-hidden />
    </Link>
  );
}

/** "Your stuff": only the things the viewer really has going on; hidden when there is nothing. */
function YourStuffSection({ rows }: { rows: StuffRow[] }) {
  const t = useTranslations('more.yourStuff');
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="more-your-stuff" data-testid="more-section-your-stuff" className={SECTION_CLASS}>
      <SectionHeading id="more-your-stuff" title={t('title')} subtitle={t('subtitle')} />
      {/* Phones: one list card with dividers. From `sm`: a two-column grid of cards. */}
      <ul className="mt-4 divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle sm:grid sm:grid-cols-2 sm:gap-3 sm:divide-y-0 sm:overflow-visible sm:rounded-none sm:border-0">
        {rows.map((row) => (
          <li key={row.key} className="min-w-0">
            <StuffRowLink row={row} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Start something": each tile disappears once the viewer has done it; the section goes with the last one. */
function StartSection({ isSeller, hasOrgApplication }: { isSeller: boolean; hasOrgApplication: boolean }) {
  const t = useTranslations('more.start');
  const links = START_LINKS.filter((l) => (l.key === 'sell' ? !isSeller : !hasOrgApplication));
  if (links.length === 0) return null;
  return (
    <section aria-labelledby="more-start" data-testid="more-section-start" className={SECTION_CLASS}>
      <SectionHeading id="more-start" title={t('title')} subtitle={t('subtitle')} />
      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {links.map((link) => {
          const Icon = START_ICONS[link.key];
          return (
            <li key={link.key} className="min-w-0">
              <Link
                href={link.href}
                prefetch={false}
                data-testid={`more-start-${link.key}`}
                className={`group flex h-full items-center gap-3 rounded-xl border border-dashed border-[#a9c6d1] bg-surface-brand-subtle p-4 transition-colors hover:border-border-brand ${FOCUS}`}
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-brand text-white">
                  <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-text-primary">{t(`${link.key}.title`)}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{t(`${link.key}.subtitle`)}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-text-brand" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * The More page (design V4, approved 2026-12-09): every part of DiaspoPlug in
 * "Explore", then only what the viewer really has going on ("Your stuff", each
 * row from live data), then "Start something" until they have. The rail holds
 * the account and help. Every link goes to a page that exists today.
 */
export function MoreView() {
  const { rows, isSeller, hasOrgApplication, startKnown } = useYourStuff();

  return (
    <div className="h-app-inner overflow-y-auto scrollbar-hide bg-background" data-testid="more-page">
      <div className="mx-auto w-full px-4 py-4 pb-10 lg:w-[80vw] lg:px-0 lg:py-6">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_16rem] xl:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="min-w-0 space-y-5">
            <MoreHero />
            <ExploreSection />
            <YourStuffSection rows={rows} />
            {startKnown && <StartSection isSeller={isSeller} hasOrgApplication={hasOrgApplication} />}
          </div>

          <MoreRail />
        </div>
      </div>
    </div>
  );
}
