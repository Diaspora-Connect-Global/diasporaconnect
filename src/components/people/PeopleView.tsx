'use client';

import { useCountryName } from '@/lib/countryName';
import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { COUNTRIES } from '@/data/CountryCodesWithFlags';
import { taxonomyOptions, useTaxonomyLabels } from '@/lib/profileTaxonomy';
import { PEOPLE_DIRECTORY_SEARCH, useProfileTaxonomy } from '@/services/gql/peopleDirectory';
import { useTaxonomySkillSearch } from '@/services/gql/taxonomy';
import { hitsToEntries, onePerSkill } from '@/lib/taxonomySkillSearch';
import { buildFlatEntries, buildSearchEntries } from '@/lib/taxonomyTree';
import { TaxonomyCombobox } from '@/components/taxonomy/TaxonomyCombobox';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@apollo/client/react';
import { useTranslations } from 'next-intl';
import { BadgeCheck, ChevronRight, MessageCircle, Search, UserPlus, Users, UsersRound, X, type LucideIcon } from 'lucide-react';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { PageHero } from '@/components/redesign/PageHero';
import { REDESIGN_IMAGES } from '@/lib/redesignImages';
import { EmptyState } from '@/components/feedback';
import { Spinner } from '@/components/ui/spinner';
import { useImageFallback } from '@/components/ui/ImageWithFallback';
import { useFriendActions } from '@/hooks/friends/useFriendActions';
import { useUserStore } from '@/store/useUserStore';
import { RECOMMENDED_PEOPLE } from '@/services/gql/postsFeed';
import { displayName } from '@/lib/displayName';
import { profileUrl } from '@/lib/profileUrl';
import { toCdnUrl } from '@/lib/cdn';
import { ICON_CHIP_CLASS, TONE_CLASS } from '@/components/more/MoreLinkCard';

const SILENT = { context: { silentErrors: true } } as const;
const SUGGESTIONS = 24;
const PAGE_SIZE = 20;
const LOOKS_LIKE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-|^[0-9a-f]{16,}$/i;
/** Filter values kept in the URL (?country=GH&sector=…&skill=…). */
const COUNTRY_PARAM = /^[A-Z]{2}$/;
const CODE_PARAM = /^[A-Z][A-Z0-9_]{1,63}$/;
const CARD_SKILLS = 3;

type Person = {
  userId: string;
  username?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  avatarUrl?: string | null;
  headline?: string | null;
  sector?: string | null;
  residenceCountry?: string | null;
  countryOfOrigin?: string | null;
  connectionStatus?: string | null;
  connectionId?: string | null;
  isVerified?: boolean | null;
  topSkills?: string[] | null;
  skillCount?: number | null;
};
type Suggestion = { profile?: Person | null; sharedCommunityCount?: number | null; sharedCommunityNames?: string[] | null; mutualConnectionCount?: number | null };
type SuggestionsData = { recommendedPeople?: { items?: Suggestion[] | null } | null };
type SearchData = { searchUsers?: { total?: number | null; hasMore?: boolean | null; profiles?: Person[] | null } | null };
type Status = 'none' | 'pending_sent' | 'pending_received' | 'connected';

function normaliseStatus(raw?: string | null): Status {
  const s = String(raw ?? '').toLowerCase();
  if (s === 'connected' || s === 'accepted') return 'connected';
  if (s === 'pending_sent' || s === 'pending') return 'pending_sent';
  if (s === 'pending_received') return 'pending_received';
  return 'none';
}

type FilterOption = { code: string; label: string };

function FilterSelect({ id, label, value, anyLabel, options, groups, onChange, disabled }: {
  id: string;
  label: string;
  value: string;
  anyLabel: string;
  options: FilterOption[];
  /** When set, the options are shown under these headings instead (e.g. sectors grouped by area). */
  groups?: { code: string; label: string; options: FilterOption[] }[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-text-secondary">
        {label}
      </label>
      {/* 16px on phones: iOS Safari zooms the page into smaller fields. */}
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full min-w-0 truncate rounded-lg border border-border-subtle bg-surface-default px-3 text-base text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand disabled:opacity-60 md:text-sm"
      >
        <option value="">{anyLabel}</option>
        {groups
          ? groups.map((g) => (
              <optgroup key={g.code} label={g.label}>
                {g.options.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            ))
          : options.map((o) => (
              <option key={o.code} value={o.code}>
                {o.label}
              </option>
            ))}
      </select>
    </div>
  );
}

function PersonAvatar({ src }: { src?: string | null }) {
  const { src: resolved, onError } = useImageFallback(src ? toCdnUrl(src) : undefined, '/PROFILE.png');
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={resolved || '/PROFILE.png'} alt="" width={48} height={48} loading="lazy" onError={onError} className="size-12 shrink-0 rounded-full border border-border-subtle object-cover" />;
}

/**
 * `/people`: people to connect with. Without a search it lists suggestions
 * (from the recommender, with the real reason: mutual connections or shared
 * communities); with `?q=` and/or the country / area / sector / skill filters
 * (`?country=GH&area=EDUCATION&sector=ACCOUNTING_FINANCE&skill=TAX`, all ANDed) it lists
 * matches from the people search, which leaves out anyone who turned
 * "Show me in search results" off. People are a plain divided list, not cards.
 * Connect / Accept / Message use the existing connection actions, and every
 * user-service rule (blocks, limits) still applies.
 */
export function PeopleView() {
  const t = useTranslations('peoplePage');
  const tIdentity = useTranslations('common.identity');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = (searchParams.get('q') ?? '').trim().slice(0, 100);
  const [draft, setDraft] = useState(query);
  const labels = useTaxonomyLabels();
  const taxonomy = useProfileTaxonomy();
  // Filters live in the URL, so reload / back / a shared link keep them. A
  // malformed or unknown value is ignored rather than sent.
  const countryParam = (searchParams.get('country') ?? '').toUpperCase();
  const country = COUNTRY_PARAM.test(countryParam) ? countryParam : '';
  const pick = (raw: string | null, known: string[]) => {
    const v = raw ?? '';
    return CODE_PARAM.test(v) && (known.length === 0 || known.includes(v)) ? v : '';
  };
  const areaCodes = useMemo(() => taxonomy.index.areas.map((a) => a.code), [taxonomy.index.areas]);
  const area = pick(searchParams.get('area'), areaCodes);
  const sector = pick(searchParams.get('sector'), taxonomy.sectors);
  const skill = pick(searchParams.get('skill'), taxonomy.skills);
  const filtered = !!(country || area || sector || skill);
  const searching = !!query || filtered;
  const me = useUserStore((s) => s.user?.userId);
  const countryName = useCountryName();
  const { addFriend, acceptRequest, sendMessage } = useFriendActions();
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [loadingMore, setLoadingMore] = useState(false);

  const searchInput = useMemo(
    () => ({
      query,
      limit: PAGE_SIZE,
      ...(country ? { residenceCountry: country } : {}),
      ...(area ? { area } : {}),
      ...(sector ? { sector } : {}),
      ...(skill ? { skills: [skill] } : {}),
    }),
    [query, country, area, sector, skill],
  );

  const suggestions = useQuery<SuggestionsData>(RECOMMENDED_PEOPLE, { variables: { limit: SUGGESTIONS }, skip: searching, fetchPolicy: 'cache-and-network', ...SILENT });
  // network-only: results are never shown from cache, so someone who has since
  // turned "Show me in search results" off can't flash up from a stale page.
  const search = useQuery<SearchData>(PEOPLE_DIRECTORY_SEARCH, { variables: { input: { ...searchInput, offset: 0 } }, skip: !searching, fetchPolicy: 'network-only', ...SILENT });

  const countryOptions = useMemo(
    () =>
      COUNTRIES.map((c) => ({ code: c.code, label: countryName(c.code) || c.name })).sort((a, b) =>
        a.label.localeCompare(b.label, labels.locale, { sensitivity: 'base' }),
      ),
    [countryName, labels.locale],
  );
  const areaOptions = useMemo(() => taxonomyOptions(areaCodes, labels.area, labels.locale), [areaCodes, labels.area, labels.locale]);
  // Sectors grouped under their area (one area only once an area is chosen). Without a tree: one flat list.
  const { area: labelArea, sector: labelSector, locale: labelLocale } = labels;
  const sectorGroups = useMemo(() => {
    const areas = taxonomy.index.areas.filter((a) => !area || a.code === area);
    return areas
      .map((a) => ({ code: a.code, label: labelArea(a.code), options: taxonomyOptions((a.sectors ?? []).map((x) => x.code), labelSector, labelLocale) }))
      .filter((g) => g.options.length > 0)
      .sort((x, y) => x.label.localeCompare(y.label, labelLocale, { sensitivity: 'base' }));
  }, [taxonomy.index.areas, area, labelArea, labelSector, labelLocale]);
  const sectorOptions = useMemo(
    () => (sectorGroups.length > 0 ? sectorGroups.flatMap((g) => g.options) : taxonomyOptions(taxonomy.sectors, labels.sector, labels.locale)),
    [sectorGroups, taxonomy.sectors, labels.sector, labels.locale],
  );
  // The skills filter searches the whole list by name instead of scrolling a select of ~600 entries.
  const skillEntries = useMemo(
    () => (taxonomy.index.areas.length > 0 ? buildSearchEntries('skill', taxonomy.index, labels.skill, labels.locale, { uniqueSkills: true }) : buildFlatEntries(taxonomy.skills, labels.skill, labels.locale)),
    [taxonomy.index, taxonomy.skills, labels.skill, labels.locale],
  );

  // Server search for the skills filter: each skill once (the filter only needs the skill, not the sector).
  const { search: searchSkills } = useTaxonomySkillSearch();
  const skillIndex = taxonomy.index;
  const serverSkillSearch = useCallback(
    async (q: string, signal: AbortSignal) => hitsToEntries(onePerSkill(await searchSkills(q, { signal })), skillIndex),
    [searchSkills, skillIndex],
  );

  type Row = { person: Person; reason?: string };
  const rows: Row[] = useMemo(() => {
    const keep = (p?: Person | null): p is Person => !!p && !!p.userId && p.userId !== me;
    if (searching) return (search.data?.searchUsers?.profiles ?? []).filter(keep).map((person) => ({ person }));
    return (suggestions.data?.recommendedPeople?.items ?? [])
      .filter((s) => keep(s?.profile))
      .map((s) => {
        const mutual = s.mutualConnectionCount ?? 0;
        const shared = (s.sharedCommunityNames ?? []).filter((n) => n && !LOOKS_LIKE_ID.test(n));
        const reason =
          mutual > 0
            ? t('mutual', { count: mutual })
            : shared.length > 0
              ? shared.length === 1
                ? t('sharedOne', { name: shared[0] })
                : t('sharedMore', { name: shared[0], count: (s.sharedCommunityCount ?? shared.length) - 1 })
              : undefined;
        return { person: s.profile as Person, reason };
      });
  }, [searching, search.data, suggestions.data, me, t]);

  const active = searching ? search : suggestions;
  const loading = active.loading && !active.data;
  const failed = !!active.error && !active.data;
  const hasMore = searching && !!search.data?.searchUsers?.hasMore;

  // One place that writes the URL: the name query and the filters together,
  // so changing one keeps the others.
  const updateParams = (patch: Record<string, string>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const setQuery = (next: string) => updateParams({ q: next.trim().slice(0, 100) });
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setQuery(draft);
  };

  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const loaded = search.data?.searchUsers?.profiles?.length ?? 0;
      await search.fetchMore({
        variables: { input: { ...searchInput, offset: loaded } },
        updateQuery: (prev, { fetchMoreResult }) => {
          const next = fetchMoreResult?.searchUsers;
          if (!next) return prev;
          const seen = new Set((prev.searchUsers?.profiles ?? []).map((p) => p.userId));
          return { searchUsers: { ...next, profiles: [...(prev.searchUsers?.profiles ?? []), ...(next.profiles ?? []).filter((p) => !seen.has(p.userId))] } };
        },
      });
    } finally {
      setLoadingMore(false);
    }
  };

  const connect = async (p: Person) => {
    setBusy(p.userId);
    try {
      if (await addFriend(p.userId)) setStatus((s) => ({ ...s, [p.userId]: 'pending_sent' }));
    } finally {
      setBusy(null);
    }
  };
  const accept = async (p: Person) => {
    if (!p.connectionId) return;
    setBusy(p.userId);
    try {
      await acceptRequest(p.connectionId);
      setStatus((s) => ({ ...s, [p.userId]: 'connected' }));
    } finally {
      setBusy(null);
    }
  };

  const btn = 'inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';
  const action = (p: Person, name: string) => {
    const st = status[p.userId] ?? normaliseStatus(p.connectionStatus);
    if (st === 'connected') {
      return (
        <button type="button" onClick={() => sendMessage(p.userId)} aria-label={`${t('message')}: ${name}`} className={`${btn} border border-border-subtle bg-surface-default text-text-primary hover:bg-surface-subtle`}>
          <MessageCircle className="size-4" aria-hidden />
          {t('message')}
        </button>
      );
    }
    if (st === 'pending_sent') {
      return (
        <button type="button" disabled className={`${btn} border border-border-subtle bg-surface-default text-text-secondary`}>
          {t('requested')}
        </button>
      );
    }
    if (st === 'pending_received' && p.connectionId) {
      return (
        <button type="button" onClick={() => accept(p)} disabled={busy === p.userId} aria-label={`${t('accept')}: ${name}`} className={`${btn} bg-surface-brand text-white hover:opacity-90`}>
          {busy === p.userId ? <Spinner className="size-4" /> : t('accept')}
        </button>
      );
    }
    return (
      <button type="button" onClick={() => connect(p)} disabled={busy === p.userId} aria-label={`${t('connect')}: ${name}`} className={`${btn} border border-text-brand text-text-brand hover:bg-surface-brand-light/40`}>
        {busy === p.userId ? <Spinner className="size-4" /> : <UserPlus className="size-4" aria-hidden />}
        {t('connect')}
      </button>
    );
  };

  const links: { href: string; icon: LucideIcon; tone: keyof typeof TONE_CLASS; title: string; hint: string }[] = [
    { href: '/requests', icon: UserPlus, tone: 'brand', title: t('links.requests'), hint: t('links.requestsHint') },
    { href: '/groups', icon: UsersRound, tone: 'info', title: t('links.groups'), hint: t('links.groupsHint') },
    { href: '/community', icon: Users, tone: 'success', title: t('links.communities'), hint: t('links.communitiesHint') },
  ];

  return (
    <div className="h-app-inner overflow-y-auto scrollbar-hide bg-background">
      <div className="mx-auto w-full space-y-5 px-4 py-4 pb-10 lg:w-[80vw] lg:px-0 lg:py-6">
        <PageHero id="people-title" eyebrow={t('eyebrow')} title={t('title')} subtitle={t('subtitle')} image={REDESIGN_IMAGES.connectCard} priority>
          <form role="search" onSubmit={onSubmit} className="flex max-w-xl items-center gap-2 rounded-full border border-border-subtle bg-surface-default p-1.5 pl-4 shadow-sm focus-within:border-border-brand">
            <label htmlFor="people-search" className="sr-only">
              {t('searchLabel')}
            </label>
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            {/* 16px on phones: iOS Safari zooms the page into smaller fields. */}
            <input
              id="people-search"
              type="search"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t('searchPlaceholder')}
              autoComplete="off"
              enterKeyHint="search"
              maxLength={100}
              className="min-w-0 flex-1 bg-transparent text-base text-text-primary outline-none placeholder:text-muted-foreground md:text-sm"
            />
            <button type="submit" className="shrink-0 rounded-full bg-surface-brand px-5 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand focus-visible:ring-offset-2">
              {t('searchButton')}
            </button>
          </form>
        </PageHero>

        {/* grid-cols-1 = minmax(0,1fr): without it the phone column grew to its widest
            unbreakable content and French/German pushed the page past the screen. */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section aria-labelledby="people-list-title" data-testid="people-list" className="min-w-0 rounded-2xl border border-border-subtle bg-surface-default p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 id="people-list-title" className="text-lg font-bold text-text-primary">
                  {query ? t('resultsTitle', { query }) : filtered ? t('filters.resultsTitle') : t('suggestedTitle')}
                </h2>
                {!searching && <p className="mt-0.5 text-sm text-text-secondary">{t('suggestedSubtitle')}</p>}
              </div>
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft('');
                    setQuery('');
                  }}
                  className="inline-flex items-center gap-1 text-sm font-medium text-text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
                >
                  <X className="size-4" aria-hidden />
                  {t('clearSearch')}
                </button>
              )}
            </div>

            <fieldset className="mt-4 min-w-0">
              <legend className="sr-only">{t('filters.legend')}</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <FilterSelect id="people-filter-country" label={t('filters.country')} anyLabel={t('filters.anyCountry')} value={country} options={countryOptions} onChange={(v) => updateParams({ country: v })} />
                {areaOptions.length > 0 && (
                  <FilterSelect
                    id="people-filter-area"
                    label={t('filters.area')}
                    anyLabel={t('filters.anyArea')}
                    value={area}
                    options={areaOptions}
                    // A sector outside the newly chosen area could never match, so it is dropped.
                    onChange={(v) => updateParams({ area: v, ...(sector && v && taxonomy.index.sectorArea.get(sector) !== v ? { sector: '' } : {}) })}
                  />
                )}
                <FilterSelect id="people-filter-sector" label={t('filters.sector')} anyLabel={t('filters.anySector')} value={sector} options={sectorOptions} groups={sectorGroups.length > 0 ? sectorGroups : undefined} disabled={sectorOptions.length === 0} onChange={(v) => updateParams({ sector: v })} />
                <div className="min-w-0">
                  {skill ? (
                    <>
                      <span className="mb-1 block text-xs font-medium text-text-secondary">{t('filters.skill')}</span>
                      <div className="flex min-h-10 min-w-0 items-center gap-1 rounded-lg border border-border-subtle bg-surface-subtle py-1 pl-3 pr-1">
                        <span className="min-w-0 flex-1 break-words text-sm text-text-primary">{labels.skill(skill)}</span>
                        <button
                          type="button"
                          onClick={() => updateParams({ skill: '' })}
                          aria-label={t('filters.removeSkill', { name: labels.skill(skill) })}
                          className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-surface-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
                        >
                          <X className="size-4" aria-hidden />
                        </button>
                      </div>
                    </>
                  ) : (
                    <TaxonomyCombobox
                      entries={skillEntries}
                      label={t('filters.skill')}
                      placeholder={t('filters.searchSkill')}
                      compact
                      disabled={skillEntries.length === 0}
                      describe={(e) => (e.parentCode ? labels.sector(e.parentCode) : '')}
                      serverSearch={taxonomy.index.areas.length > 0 ? serverSkillSearch : undefined}
                      onSelect={(e) => updateParams({ skill: e.code })}
                    />
                  )}
                </div>
              </div>
              {!!taxonomy.error && sectorOptions.length === 0 && <p className="mt-1 text-xs text-text-secondary">{t('filters.unavailable')}</p>}
              {filtered && (
                <button
                  type="button"
                  onClick={() => updateParams({ country: '', area: '', sector: '', skill: '' })}
                  className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand"
                >
                  <X className="size-4" aria-hidden />
                  {t('filters.clear')}
                </button>
              )}
            </fieldset>

            {loading ? (
              <div className="flex justify-center py-10">
                <Spinner className="size-6 text-text-brand" />
              </div>
            ) : failed ? (
              <div className="py-8 text-center">
                <p className="text-sm text-text-secondary">{t('loadFailed')}</p>
                <button type="button" onClick={() => active.refetch()} className="mt-2 text-sm font-medium text-text-brand hover:underline">
                  {t('retry')}
                </button>
              </div>
            ) : rows.length === 0 ? (
              <div className="py-6">
                <EmptyState size="sm" icon={Users} title={query ? t('noResults', { query }) : filtered ? t('filters.noResults') : t('noSuggestions')} />
              </div>
            ) : (
              <ul className="-mx-2 mt-3 divide-y divide-border-subtle">
                {rows.map(({ person: p, reason }) => {
                  const name = displayName(p, tIdentity('unknownUser'));
                  const where = countryName(p.residenceCountry) || countryName(p.countryOfOrigin);
                  const sectorText = labels.sector(p.sector);
                  // Without a headline, the sector leads the line as before; with one, it moves to the skills line.
                  const about = [p.headline?.trim() || sectorText, where].filter(Boolean).join(' · ');
                  const skills = (p.topSkills ?? []).filter(Boolean).slice(0, CARD_SKILLS);
                  const moreSkills = Math.max(0, (p.skillCount ?? skills.length) - skills.length);
                  const sectorOnSkillsLine = !!p.headline?.trim() && !!sectorText;
                  return (
                    <li key={p.userId} className="flex min-w-0 items-center gap-3 px-2 py-3">
                      <Link href={profileUrl({ username: p.username, userId: p.userId })} prefetch={false} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-brand">
                        <PersonAvatar src={p.avatarUrl} />
                        <span className="min-w-0 flex-1">
                          <span className="flex min-w-0 items-center gap-1">
                            <span className="truncate text-sm font-semibold text-text-primary hover:underline">{name}</span>
                            {p.isVerified && (
                              <>
                                <BadgeCheck className="size-4 shrink-0 text-text-brand" aria-hidden />
                                <span className="sr-only">{t('verified')}</span>
                              </>
                            )}
                          </span>
                          {about && <span className="block truncate text-xs text-text-secondary">{about}</span>}
                          {(sectorOnSkillsLine || skills.length > 0) && (
                            <span className="mt-1 flex min-w-0 flex-wrap items-center gap-1">
                              {sectorOnSkillsLine && <span className="max-w-full truncate text-xs font-medium text-text-primary">{sectorText}</span>}
                              {skills.length > 0 && <span className="sr-only">{t('filters.skillsLabel')}:</span>}
                              {skills.map((s) => (
                                <span key={s} className="max-w-[11rem] truncate rounded-full bg-surface-subtle px-2 py-0.5 text-xs text-text-secondary">
                                  {labels.skill(s)}
                                </span>
                              ))}
                              {moreSkills > 0 && (
                                <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-xs text-text-secondary">
                                  <span aria-hidden>{t('filters.moreSkills', { count: moreSkills })}</span>
                                  <span className="sr-only">{t('filters.moreSkillsLabel', { count: moreSkills })}</span>
                                </span>
                              )}
                            </span>
                          )}
                          {reason && <span className="mt-0.5 block truncate text-xs font-medium text-text-brand">{reason}</span>}
                        </span>
                      </Link>
                      {action(p, name)}
                    </li>
                  );
                })}
              </ul>
            )}

            {hasMore && rows.length > 0 && (
              <div className="mt-4 flex justify-center">
                <button type="button" onClick={loadMore} disabled={loadingMore} className={`${btn} border border-border-subtle bg-surface-default text-text-primary hover:bg-surface-subtle`}>
                  {loadingMore ? <Spinner className="size-4" /> : t('loadMore')}
                </button>
              </div>
            )}
          </section>

          <aside aria-labelledby="people-more-title" data-testid="people-more" className="h-fit min-w-0 rounded-2xl border border-border-subtle bg-surface-default p-5 shadow-sm lg:sticky lg:top-0">
            <h2 id="people-more-title" className="text-base font-bold text-text-primary">
              {t('links.title')}
            </h2>
            <ul className="-mx-2 mt-2 divide-y divide-border-subtle">
              {links.map(({ href, icon: Icon, tone, title, hint }) => (
                <li key={href}>
                  <Link href={href} prefetch={false} className="flex min-w-0 items-center gap-3 rounded-lg px-2 py-3 hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-text-brand">
                    <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${ICON_CHIP_CLASS}`}>
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-text-primary">{title}</span>
                      <span className="block truncate text-xs text-text-secondary">{hint}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-text-secondary" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    </div>
  );
}
