'use client';

import { useTranslations } from 'next-intl';
import { FileText, Headset, Info, ShieldCheck, type LucideIcon } from 'lucide-react';
import { DrawerRow, DrawerSection, MenuShell, usePageMenuActive } from '@/components/shell/RailMenu';
import { FEATURED_ICONS, PLACE_ICONS } from '@/components/more/moreIcons';
import { EXPLORE_FEATURED, EXPLORE_PLACES, MORE_RAIL_LINKS } from '@/components/more/moreLinks';

const HELP_ICONS: Record<(typeof MORE_RAIL_LINKS)[number]['key'], LucideIcon> = {
  contact: Headset,
  privacy: ShieldCheck,
  terms: FileText,
  about: Info,
};

function Lists() {
  const t = useTranslations('more');
  const tLegal = useTranslations('legal');
  return (
    <>
      <DrawerSection id="dm-explore" title={t('drawer.explore')}>
        {EXPLORE_FEATURED.map((item) => (
          <DrawerRow key={item.key} href={item.href} icon={FEATURED_ICONS[item.key]} label={t(`featured.${item.key}.title`)} testId={`dm-${item.key}`} />
        ))}
        {EXPLORE_PLACES.map((place) => (
          <DrawerRow key={place.key} href={place.href} icon={PLACE_ICONS[place.key]} label={t(`places.${place.key}.title`)} testId={`dm-${place.key}`} />
        ))}
      </DrawerSection>
      <DrawerSection id="dm-help" title={t('drawer.help')}>
        {MORE_RAIL_LINKS.map((l) => (
          <DrawerRow
            key={l.key}
            href={l.href}
            icon={HELP_ICONS[l.key]}
            label={l.key === 'contact' ? tLegal('contact') : t(`rail.links.${l.key}`)}
            testId={`dm-${l.key}`}
          />
        ))}
      </DrawerSection>
    </>
  );
}

/**
 * Pages without side rails: the drawer holds the app's standard menu, built from the
 * More page's own data (moreLinks) so the two cannot drift. Rendered by the header
 * only while no page supplies its own drawer content.
 */
export function DefaultRailMenu() {
  const pageMenu = usePageMenuActive();
  if (pageMenu) return null;
  return (
    <MenuShell>
      <Lists />
    </MenuShell>
  );
}
