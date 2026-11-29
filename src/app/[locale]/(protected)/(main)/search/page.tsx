'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams, useParams } from 'next/navigation';
import { useApolloClient } from '@apollo/client/react';
import {
  Kind, OperationTypeNode, visit,
  type DocumentNode, type FragmentDefinitionNode, type SelectionNode, type VariableDefinitionNode,
} from 'graphql';
import { useTranslations } from 'next-intl';
import { useCountryName } from '@/lib/countryName';
import { useTaxonomyLabels } from '@/lib/profileTaxonomy';
import { Link } from '@/i18n/navigation';
import { useSearchStore, type SearchTab } from '@/store/useSearchStore';
import { SEARCH_USERS } from '@/services/gql/connection';
import { SEARCH_GROUPS } from '@/services/gql/groups';
import { SEARCH_COMMUNITIES } from '@/services/gql/community';
import { SEARCH_ASSOCIATIONS } from '@/services/gql/associations';
import { SEARCH_PRODUCTS, SEARCH_MARKETPLACE_SERVICES } from '@/services/gql/marketplace';
import { SEARCH_EVENTS } from '@/services/gql/events';
import { SEARCH_OPPORTUNITIES } from '@/services/gql/opportunities';
import {
  Users, Briefcase, UsersRound, CalendarDays, ShoppingBag,
  Building2, Network, Clock, ChevronRight,
} from 'lucide-react';
import { NoResults } from '@/components/feedback';
import PageLoader from '@/components/custom/PageLoader';
import { profileUrl } from '@/lib/profileUrl';

import { compensationText } from '@/lib/compensation';
// ─── Helpers ─────────────────────────────────────────────────────────────────

function generateVariants(query: string): string[] {
  const trimmed = query.trim();
  const seen = new Set<string>([trimmed]);
  const out: string[] = [trimmed];
  const push = (s: string) => {
    const clean = s.trim();
    if (clean.length >= 2 && !seen.has(clean)) { seen.add(clean); out.push(clean); }
  };

  const VOWELS = 'aeiou';
  const isVowel = (c: string) => VOWELS.includes(c.toLowerCase());

  const tokens = trimmed.split(/\s+/).filter(t => t.length >= 2);
  if (tokens.length > 1) tokens.forEach(t => push(t));

  const words = tokens.length >= 1 ? tokens : [trimmed];
  for (const word of words) {
    if (word.length < 3) continue;
    const lower = word.toLowerCase();

    // Adjacent transpositions — vowel↔consonant swaps first ("Fram" → "Farm")
    const vcSwaps: string[] = [];
    const otherSwaps: string[] = [];
    for (let i = 0; i < word.length - 1; i++) {
      const chars = [...word];
      [chars[i], chars[i + 1]] = [chars[i + 1], chars[i]];
      const v = chars.join('');
      if (v === word) continue;
      if (isVowel(word[i]) !== isVowel(word[i + 1])) vcSwaps.push(v);
      else otherSwaps.push(v);
    }

    // Vowel substitutions — replace each vowel with the 4 other vowels ("Ferm" → "Farm")
    const vowelSubs: string[] = [];
    for (let i = 0; i < lower.length; i++) {
      if (!isVowel(lower[i])) continue;
      for (const v of VOWELS) {
        if (v === lower[i]) continue;
        const chars = [...lower];
        chars[i] = v;
        vowelSubs.push(chars.join(''));
      }
    }

    // Single-char deletions — removes duplicate/extra keystrokes ("Faarm" → "Farm")
    const deletions: string[] = [];
    for (let i = 0; i < word.length; i++) {
      deletions.push(word.slice(0, i) + word.slice(i + 1));
    }

    if (word.length <= 5) {
      vcSwaps.forEach(v => push(v));
      vowelSubs.forEach(v => push(v));
      push(lower.slice(0, -1));
      otherSwaps.forEach(v => push(v));
      deletions.forEach(v => push(v));
    } else {
      push(lower.slice(0, -1));
      vcSwaps.forEach(v => push(v));
      if (word.length >= 6) push(lower.slice(0, -2));
      vowelSubs.forEach(v => push(v));
      deletions.forEach(v => push(v));
      otherSwaps.forEach(v => push(v));
    }
  }
  return out.slice(0, 10);
}

// ─── Search requests: one per wave ───────────────────────────────────────────
//
// Each search used to be its own request (8 on "All"), and a query that matched
// nothing walked up to 9 typo variants one WAVE at a time: up to 80 requests in
// 10 serial waves behind the loader (measured on production: ~1.4 s per wave of
// 8, ~14 s for 10). A wave is now ONE request carrying every search it needs —
// the same documents, merged — which the gateway answers in ~0.5 s.

type SearchField = 'users' | 'groups' | 'comms' | 'assocs' | 'products' | 'services' | 'events' | 'opps';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FieldResults = Partial<Record<SearchField, any>>;

const FIELD_DOCS: Record<SearchField, DocumentNode> = {
  users: SEARCH_USERS,
  groups: SEARCH_GROUPS,
  comms: SEARCH_COMMUNITIES,
  assocs: SEARCH_ASSOCIATIONS,
  products: SEARCH_PRODUCTS,
  services: SEARCH_MARKETPLACE_SERVICES,
  events: SEARCH_EVENTS,
  opps: SEARCH_OPPORTUNITIES,
};

/** Root field of each document, and the list inside it. */
const ROOT_FIELD: Record<SearchField, string> = {
  users: 'searchUsers',
  groups: 'searchGroups',
  comms: 'searchCommunities',
  assocs: 'searchAssociations',
  products: 'searchProducts',
  services: 'searchMarketplaceServices',
  events: 'searchEvents',
  opps: 'searchOpportunities',
};
const LIST_KEY: Record<SearchField, string> = {
  users: 'profiles',
  groups: 'groups',
  comms: 'communities',
  assocs: 'associations',
  products: 'products',
  services: 'services',
  events: 'events',
  opps: 'opportunities',
};

/** The searches each tab runs (same sets as before). */
const TAB_FIELDS: Record<SearchTab, SearchField[]> = {
  all: ['users', 'groups', 'comms', 'assocs', 'products', 'services', 'events', 'opps'],
  people: ['users'],
  opportunities: ['opps'],
  groups: ['groups'],
  events: ['events'],
  marketplace: ['products', 'services'],
  communities: ['comms'],
  associations: ['assocs'],
};

/** Each document's own variables — unchanged from the per-search requests. */
function fieldVariables(f: SearchField, q: string, limit: number, offset: number, page: number): Record<string, unknown> {
  switch (f) {
    case 'users':    return { searchUsersInput: { query: q, limit, offset } };
    case 'groups':   return { query: q, searchLimit: limit, searchOffset: offset };
    case 'comms':    return { input: { searchTerm: q, page, limit } };
    case 'assocs':   return { input: { page, limit } };
    case 'products': return { input: { query: q, page, limit } };
    case 'services': return { input: { query: q, page, limit } };
    case 'events':   return { input: { searchTerm: q, limit, offset } };
    case 'opps':     return { input: { searchTerm: q, limit, offset } };
  }
}

const mergedDocs = new Map<string, DocumentNode>();

/**
 * One operation holding the given searches' root fields. Variables are prefixed
 * with the field (`$input` → `$comms_input`) so the documents can't clash.
 */
function mergedDocument(fields: SearchField[]): DocumentNode {
  const cacheKey = fields.join(',');
  const hit = mergedDocs.get(cacheKey);
  if (hit) return hit;
  const variableDefinitions: VariableDefinitionNode[] = [];
  const selections: SelectionNode[] = [];
  const fragments = new Map<string, FragmentDefinitionNode>();
  for (const f of fields) {
    const renamed = visit(FIELD_DOCS[f], {
      Variable: (node) => ({ ...node, name: { ...node.name, value: `${f}_${node.name.value}` } }),
    });
    for (const def of renamed.definitions) {
      if (def.kind === Kind.OPERATION_DEFINITION) {
        variableDefinitions.push(...(def.variableDefinitions ?? []));
        selections.push(...def.selectionSet.selections);
      } else if (def.kind === Kind.FRAGMENT_DEFINITION) {
        fragments.set(def.name.value, def);
      }
    }
  }
  const doc: DocumentNode = {
    kind: Kind.DOCUMENT,
    definitions: [
      {
        kind: Kind.OPERATION_DEFINITION,
        operation: OperationTypeNode.QUERY,
        name: { kind: Kind.NAME, value: `SearchPage_${fields.join('_')}` },
        variableDefinitions,
        selectionSet: { kind: Kind.SELECTION_SET, selections },
      },
      ...fragments.values(),
    ],
  };
  mergedDocs.set(cacheKey, doc);
  return doc;
}

/** Typo variants asked at the same time while looking for "similar" results. */
const FALLBACK_BATCH = 3;

/** True when none of `fields` found anything (the old `exactEmpty` / `fbEmpty`). */
function isEmptyFor(fields: SearchField[], results: FieldResults | null | undefined): boolean {
  return fields.every((f) => !results?.[f]?.[LIST_KEY[f]]?.length);
}

// ─── Types ───────────────────────────────────────────────────────────────────

interface UserProfile {
  userId: string; username?: string | null; firstName: string; lastName: string;
  headline?: string; sector?: string; residenceCountry?: string;
  avatarUrl?: string; connectionStatus?: string;
}
interface Group {
  id: string; name: string; description?: string;
  privacy?: string; memberCount?: number;
}
interface Community {
  id: string; name: string; memberCount?: number;
  joinPolicy?: string; avatarUrl?: string;
}
interface Association {
  id: string; name: string; memberCount?: number;
  joinPolicy?: string; avatarUrl?: string;
  associationType?: { id: string; name: string };
}
interface Product {
  id: string; title: string; price?: number; currency?: string; images?: string[];
}
interface Event {
  id: string; title: string; startAt?: string;
  eventCategory?: string; visibility?: string;
}
interface Opportunity {
  id: string; title: string; category?: string; location?: string;
  deadline?: string; compensationMin?: number; compensationMax?: number;
  compensationCurrency?: string; type?: string;
}
interface Service {
  id: string;
  title: string;
  base_price?: number;
  currency?: string;
  vendor_id?: string;
}

// ─── Card Components ──────────────────────────────────────────────────────────

function Avatar({ src, name, size = 10 }: { src?: string; name: string; size?: number }) {
  const initials = name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={name} className={`w-${size} h-${size} rounded-full object-cover shrink-0`} />
  ) : (
    <div className={`w-${size} h-${size} rounded-full bg-surface-hover flex items-center justify-center text-text-secondary text-xs font-semibold shrink-0`}>
      {initials}
    </div>
  );
}

function Badge({ label, variant = 'default' }: { label: string; variant?: 'default' | 'brand' | 'success' }) {
  const cls = {
    default: 'bg-surface-hover text-text-secondary',
    brand: 'bg-text-brand/10 text-text-brand',
    success: 'bg-green-100 text-green-700',
  }[variant];
  return <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-medium ${cls}`}>{label}</span>;
}

function HighlightText({ text, query }: { text: string; query: string }) {
  if (!query.trim() || !text) return <>{text}</>;
  const tokens = query.trim().split(/\s+/).filter((t) => t.length >= 2);
  if (!tokens.length) return <>{text}</>;
  const pattern = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const regex = new RegExp(`(${pattern})`, 'gi');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, i) =>
        regex.test(part) ? (
          <mark key={i} className="bg-transparent text-text-brand font-semibold not-italic">{part}</mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

function PeopleCard({ profile, query }: { profile: UserProfile; query: string }) {
  const name = `${profile.firstName} ${profile.lastName}`;
  const countryName = useCountryName();
  // Sector is a fixed-list code (e.g. ACCOUNTING_FINANCE); show its label.
  const { sector: sectorLabelOf } = useTaxonomyLabels();
  const tConn = useTranslations('networking.interestsPanel.matches');
  const tReq = useTranslations('requestsPage');
  // Gateway sends lowercase none | pending_sent | pending_received | connected | self.
  // Only real relationships get a badge; none/self/empty print nothing.
  const status = String(profile.connectionStatus ?? '').toLowerCase();
  const statusLabel =
    status === 'connected' ? tConn('connected')
    : status === 'pending_sent' || status === 'pending_received' ? tReq('pending')
    : null;
  return (
    <Link href={profileUrl({ username: profile.username, userId: profile.userId })} className="flex items-center gap-3 p-3 rounded-lg hover:bg-surface-hover transition-colors">
      <Avatar src={profile.avatarUrl} name={name} />
      <div className="flex-1 min-w-0">
        <p className="text-text-primary text-sm font-medium truncate"><HighlightText text={name} query={query} /></p>
        <p className="text-text-secondary text-xs truncate">{profile.headline || sectorLabelOf(profile.sector)}</p>
        {profile.residenceCountry && (
          <p className="text-text-secondary text-xs truncate">{countryName(profile.residenceCountry)}</p>
        )}
      </div>
      {statusLabel && <Badge label={statusLabel} variant="brand" />}
    </Link>
  );
}

function GroupCard({ group, query }: { group: Group; query: string }) {
  return (
    <Link href={`/groups/${group.id}`} className="flex items-center gap-3 p-3 rounded-lg hover:bg-surface-hover transition-colors">
      <div className="w-10 h-10 rounded-lg bg-surface-hover flex items-center justify-center shrink-0">
        <UsersRound className="w-5 h-5 text-text-secondary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-text-primary text-sm font-medium truncate"><HighlightText text={group.name} query={query} /></p>
        {group.memberCount != null && (
          <p className="text-text-secondary text-xs">{group.memberCount.toLocaleString()} members</p>
        )}
      </div>
      {group.privacy && <Badge label={group.privacy} />}
    </Link>
  );
}

function CommunityCard({ community, query }: { community: Community; query: string }) {
  return (
    <Link href={`/community/${community.id}`} className="flex items-center gap-3 p-3 rounded-lg hover:bg-surface-hover transition-colors">
      <Avatar src={community.avatarUrl} name={community.name} />
      <div className="flex-1 min-w-0">
        <p className="text-text-primary text-sm font-medium truncate"><HighlightText text={community.name} query={query} /></p>
        {community.memberCount != null && (
          <p className="text-text-secondary text-xs">{community.memberCount.toLocaleString()} members</p>
        )}
      </div>
      {community.joinPolicy && <Badge label={community.joinPolicy} />}
    </Link>
  );
}

function AssociationCard({ association, query }: { association: Association; query: string }) {
  return (
    <Link href={`/association/${association.id}`} className="flex items-center gap-3 p-3 rounded-lg hover:bg-surface-hover transition-colors">
      <Avatar src={association.avatarUrl} name={association.name} />
      <div className="flex-1 min-w-0">
        <p className="text-text-primary text-sm font-medium truncate"><HighlightText text={association.name} query={query} /></p>
        <p className="text-text-secondary text-xs">
          {association.memberCount != null && `${association.memberCount.toLocaleString()} members`}
          {association.associationType && ` · ${association.associationType.name}`}
        </p>
      </div>
    </Link>
  );
}

function ProductCard({ product, query }: { product: Product; query: string }) {
  const img = product.images?.[0];
  return (
    <Link href="/marketplace" className="flex items-center gap-3 p-3 rounded-lg hover:bg-surface-hover transition-colors">
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt={product.title} className="w-10 h-10 rounded object-cover shrink-0" />
      ) : (
        <div className="w-10 h-10 rounded bg-surface-hover flex items-center justify-center shrink-0">
          <ShoppingBag className="w-5 h-5 text-text-secondary" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-text-primary text-sm font-medium truncate"><HighlightText text={product.title} query={query} /></p>
        {product.price != null && (
          <p className="text-text-brand text-xs font-semibold">
            {product.currency} {product.price.toLocaleString()}
          </p>
        )}
      </div>
    </Link>
  );
}

function EventCard({ event, query }: { event: Event; query: string }) {
  const date = event.startAt ? new Date(event.startAt).toLocaleDateString() : null;
  return (
    <Link href={`/events/${event.id}`} className="flex items-center gap-3 p-3 rounded-lg hover:bg-surface-hover transition-colors">
      <div className="w-10 h-10 rounded-lg bg-surface-hover flex items-center justify-center shrink-0">
        <CalendarDays className="w-5 h-5 text-text-secondary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-text-primary text-sm font-medium truncate"><HighlightText text={event.title} query={query} /></p>
        <p className="text-text-secondary text-xs">
          {date && `${date}`}{event.eventCategory && ` · ${event.eventCategory}`}
        </p>
      </div>
      {event.visibility && <Badge label={event.visibility} />}
    </Link>
  );
}

function OpportunityCard({ opportunity, query }: { opportunity: Opportunity; query: string }) {
  // compensationMin/Max are integer minor units; compensationText divides by 100 once.
  const comp = (opportunity.compensationMin != null) && (opportunity.compensationMax != null)
    ? compensationText(opportunity.compensationMin, opportunity.compensationMax, opportunity.compensationCurrency)
    : null;
  return (
    <Link href={`/opportunities/${opportunity.id}`} className="flex items-center gap-3 p-3 rounded-lg hover:bg-surface-hover transition-colors">
      <div className="w-10 h-10 rounded-lg bg-surface-hover flex items-center justify-center shrink-0">
        <Briefcase className="w-5 h-5 text-text-secondary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-text-primary text-sm font-medium truncate"><HighlightText text={opportunity.title} query={query} /></p>
        <p className="text-text-secondary text-xs truncate">
          {[opportunity.category, opportunity.location].filter(Boolean).join(' · ')}
        </p>
        {comp && <p className="text-text-brand text-xs font-medium">{comp.trim()}</p>}
      </div>
      {opportunity.deadline && (
        <span className="text-[10px] text-text-secondary shrink-0">
          {new Date(opportunity.deadline).toLocaleDateString()}
        </span>
      )}
    </Link>
  );
}

function ServiceCard({ service, query }: { service: Service; query: string }) {
  return (
    <Link href="/marketplace" className="flex items-center gap-3 p-3 rounded-lg hover:bg-surface-hover transition-colors">
      <div className="w-10 h-10 rounded bg-surface-hover flex items-center justify-center shrink-0">
        <Briefcase className="w-5 h-5 text-text-secondary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-text-primary text-sm font-medium truncate"><HighlightText text={service.title} query={query} /></p>
        {service.base_price != null && (
          <p className="text-text-brand text-xs font-semibold">{service.currency} {service.base_price.toLocaleString()}</p>
        )}
      </div>
      <Badge label="Service" />
    </Link>
  );
}

// ─── Empty / No-query States ──────────────────────────────────────────────────

function FallbackBanner({ originalQuery, fallbackQuery }: { originalQuery: string; fallbackQuery: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 mb-4 rounded-lg bg-surface-subtle border border-border-subtle text-sm">
      <span className="text-text-secondary">No exact results for</span>
      <span className="font-medium text-text-primary">&ldquo;{originalQuery}&rdquo;</span>
      <span className="text-text-secondary">— showing similar results for</span>
      <span className="font-medium text-text-brand">&ldquo;{fallbackQuery}&rdquo;</span>
    </div>
  );
}

const SUGGESTED_CATEGORIES = ['Networking', 'Jobs', 'Events near me', 'Diaspora groups', 'Marketplace'];

function EmptyQuery({ recentSearches, onSearch }: { recentSearches: string[]; onSearch: (q: string) => void }) {
  return (
    <div className="py-6 space-y-6">
      {recentSearches.length > 0 && (
        <div>
          <p className="text-text-secondary text-xs font-semibold uppercase tracking-wide mb-2 px-1">Recent</p>
          <div className="space-y-1">
            {recentSearches.slice(0, 6).map((r) => (
              <button key={r} onClick={() => onSearch(r)}
                className="flex items-center gap-2 w-full px-2 py-2 rounded-lg hover:bg-surface-hover text-left transition-colors">
                <Clock className="w-4 h-4 text-text-secondary shrink-0" />
                <span className="text-text-primary text-sm">{r}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <p className="text-text-secondary text-xs font-semibold uppercase tracking-wide mb-2 px-1">Explore</p>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_CATEGORIES.map((cat) => (
            <button key={cat} onClick={() => onSearch(cat)}
              className="px-3 py-1.5 rounded-full border border-border-subtle text-text-secondary text-sm hover:bg-surface-hover transition-colors">
              {cat}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Tab config ───────────────────────────────────────────────────────────────

const TABS: { id: SearchTab; label: string; icon: React.ReactNode }[] = [
  { id: 'all',           label: 'All',          icon: <Network className="w-4 h-4" /> },
  { id: 'people',        label: 'People',        icon: <Users className="w-4 h-4" /> },
  { id: 'opportunities', label: 'Opportunities', icon: <Briefcase className="w-4 h-4" /> },
  { id: 'groups',        label: 'Groups',        icon: <UsersRound className="w-4 h-4" /> },
  { id: 'events',        label: 'Events',        icon: <CalendarDays className="w-4 h-4" /> },
  { id: 'marketplace',   label: 'Marketplace',   icon: <ShoppingBag className="w-4 h-4" /> },
  { id: 'communities',   label: 'Communities',   icon: <Building2 className="w-4 h-4" /> },
  { id: 'associations',  label: 'Associations',  icon: <Network className="w-4 h-4" /> },
];

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function SearchPage() {
  const t = useTranslations('search');
  const tf = useTranslations('feedback');
  const searchParams = useSearchParams();
  useParams(); // locale available via useParams if needed
  const urlQuery = searchParams.get('q') ?? '';

  const { query, activeTab, setQuery, setActiveTab, recentSearches, addRecentSearch } = useSearchStore();
  const [pages, setPages] = useState<Record<SearchTab, number>>({
    all: 1, people: 1, opportunities: 1, groups: 1,
    events: 1, marketplace: 1, communities: 1, associations: 1,
  });

  const PAGE_SIZE = 20;
  const ALL_LIMIT = 3;

  // Sync URL query → store on mount
  useEffect(() => {
    if (urlQuery && urlQuery !== query) {
      setQuery(urlQuery);
      addRecentSearch(urlQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQuery]);

  // ── Searches ────────────────────────────────────────────────────────────────
  // Like the per-search hooks they replace, each search keeps its latest answer
  // until it is asked again (so the sidebar keeps every tab's count while one
  // tab is open), but only for the query it was asked with.
  const client = useApolloClient();
  const [results, setResults] = useState<Partial<Record<SearchField, { q: string; data: unknown }>>>({});
  const [primaryRun, setPrimaryRun] = useState<{ key: string; loading: boolean }>({ key: '', loading: false });
  // The typo-variant fallback for one query|tab: `variant` + `data` once a
  // variant found something, `running` while the walk is under way.
  const [fallback, setFallback] = useState<{ key: string; variant: string | null; data: FieldResults | null; running: boolean }>(
    { key: '', variant: null, data: null, running: false },
  );
  const seqRef = useRef(0); // the newest search wins; older ones stop at their next await

  /** One request for `fields` (search results are not written to the persisted Apollo cache). */
  const fetchWave = useCallback(
    async (fields: SearchField[], q: string, limit: number, offset: number, page: number): Promise<FieldResults> => {
      const ask = (f: SearchField) =>
        client
          .query({ query: FIELD_DOCS[f], variables: fieldVariables(f, q, limit, offset, page), fetchPolicy: 'no-cache' })
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .then((r) => ({ [f]: (r.data as any)?.[ROOT_FIELD[f]] }) as FieldResults)
          .catch(() => ({}) as FieldResults);
      if (fields.length === 1) return ask(fields[0]);

      const variables: Record<string, unknown> = {};
      for (const f of fields) {
        for (const [k, v] of Object.entries(fieldVariables(f, q, limit, offset, page))) variables[`${f}_${k}`] = v;
      }
      try {
        const r = await client.query({ query: mergedDocument(fields), variables, fetchPolicy: 'no-cache' });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const data = r.data as any;
        if (data) {
          const out: FieldResults = {};
          for (const f of fields) out[f] = data[ROOT_FIELD[f]];
          return out;
        }
      } catch {
        /* fall through */
      }
      // Every root search field is non-null, so ONE failing search nulls the whole
      // merged answer. Then ask each search on its own, as before, so one failing
      // service never blanks the other sections.
      return Object.assign({}, ...(await Promise.all(fields.map(ask))));
    },
    [client],
  );

  const runSearch = async (q: string, tab: SearchTab, pg: typeof pages) => {
    const seq = ++seqRef.current;
    const key = `${q}|${tab}`;
    setFallback({ key, variant: null, data: null, running: false });
    if (!q.trim()) {
      setPrimaryRun({ key, loading: false });
      return;
    }
    const isAll = tab === 'all';
    const limit = isAll ? ALL_LIMIT : PAGE_SIZE;
    const offset = isAll ? 0 : (pg[tab] - 1) * PAGE_SIZE;
    const page   = isAll ? 1 : pg[tab];
    const fields = TAB_FIELDS[tab];

    setPrimaryRun({ key, loading: true });
    const exact = await fetchWave(fields, q, limit, offset, page);
    if (seq !== seqRef.current) return;
    setResults((prev) => {
      const next = { ...prev };
      for (const f of fields) next[f] = { q, data: exact[f] };
      return next;
    });
    if (!isEmptyFor(fields, exact)) {
      setPrimaryRun({ key, loading: false });
      return;
    }

    // Nothing matched exactly: the typo variants, IN ORDER — the first that finds
    // anything wins (the same rule as before). One request per variant, three
    // variants at a time (measured: a 9-variant walk ~4.3 s one by one, ~2.9 s
    // in threes); a later variant is only taken when every earlier one is empty.
    // Associations ignore the query, so asking them again could only repeat the
    // empty answer above — they are left out of the walk.
    const variants = generateVariants(q).slice(1);
    const fbFields = fields.filter((f) => f !== 'assocs');
    if (variants.length === 0 || fbFields.length === 0) {
      setPrimaryRun({ key, loading: false });
      return;
    }
    setFallback({ key, variant: null, data: null, running: true });
    setPrimaryRun({ key, loading: false });
    for (let i = 0; i < variants.length; i += FALLBACK_BATCH) {
      const batch = variants.slice(i, i + FALLBACK_BATCH);
      const answers = await Promise.all(batch.map((v) => fetchWave(fbFields, v, PAGE_SIZE, 0, 1)));
      if (seq !== seqRef.current) return;
      const hit = answers.findIndex((a) => !isEmptyFor(fbFields, a));
      if (hit >= 0) {
        setFallback({ key, variant: batch[hit], data: answers[hit], running: false });
        return;
      }
    }
    setFallback({ key, variant: null, data: null, running: false });
  };

  const runDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The query|tab the searches were last actually fired for. Until it matches
  // the current one (the short coalescing window below) the results on screen
  // belong to nothing yet, so the page must not claim "no results".
  const [ranKey, setRanKey] = useState<string | null>(null);

  useEffect(() => {
    if (runDebounceRef.current) clearTimeout(runDebounceRef.current);
    // Only coalesces the URL → store sync on mount and same-tick tab changes:
    // queries come from the URL or a click here, never from keystrokes.
    runDebounceRef.current = setTimeout(() => {
      setRanKey(`${query}|${activeTab}`);
      void runSearch(query, activeTab, pages);
    }, 50);
    return () => { if (runDebounceRef.current) clearTimeout(runDebounceRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, activeTab]);

  // Stop an unfinished walk from updating state after the page has gone.
  useEffect(() => () => { seqRef.current++; }, []);

  const handleTabChange = (tab: SearchTab) => {
    setActiveTab(tab);
    setPages((p) => ({ ...p, [tab]: 1 }));
  };

  const handleLoadMore = () => {
    const nextPages = { ...pages, [activeTab]: pages[activeTab] + 1 };
    setPages(nextPages);
    void runSearch(query, activeTab, nextPages);
  };

  // ── Data extraction ─────────────────────────────────────────────────────────
  const currentKey = `${query}|${activeTab}`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = (f: SearchField): any => { const r = results[f]; return r && r.q === query ? r.data : undefined; };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fb = (f: SearchField): any => (fallback.key === currentKey ? fallback.data?.[f] : undefined);
  const fallbackQuery = fallback.key === currentKey && fallback.data ? fallback.variant : null;

  const users:    UserProfile[] = d('users')?.profiles ?? [];
  const groups:   Group[]       = d('groups')?.groups ?? [];
  const comms:    Community[]   = d('comms')?.communities ?? [];
  const assocs:   Association[] = d('assocs')?.associations ?? [];
  const products:  Product[]     = d('products')?.products ?? [];
  const services:  Service[]    = d('services')?.services ?? [];
  const events:    Event[]       = d('events')?.events ?? [];
  const opps:     Opportunity[] = d('opps')?.opportunities ?? [];

  // Fallback data
  const fbUsers:    UserProfile[] = fb('users')?.profiles ?? [];
  const fbGroups:   Group[]       = fb('groups')?.groups ?? [];
  const fbComms:    Community[]   = fb('comms')?.communities ?? [];
  const fbAssocs:   Association[] = fb('assocs')?.associations ?? [];
  const fbProducts:  Product[]     = fb('products')?.products ?? [];
  const fbServices:  Service[]    = fb('services')?.services ?? [];
  const fbEvents:    Event[]       = fb('events')?.events ?? [];
  const fbOpps:     Opportunity[] = fb('opps')?.opportunities ?? [];

  const totals: Record<SearchTab, number> = {
    all:           0,
    people:        d('users')?.total ?? 0,
    groups:        d('groups')?.total ?? 0,
    communities:   d('comms')?.total ?? 0,
    associations:  d('assocs')?.total ?? 0,
    marketplace:   d('products')?.total ?? 0,
    events:        d('events')?.total ?? 0,
    opportunities: d('opps')?.total ?? 0,
  };

  const hasMore = (): boolean => {
    const total = totals[activeTab];
    return total > pages[activeTab] * PAGE_SIZE;
  };

  // ── Section renderer for "All" tab ─────────────────────────────────────────
  function AllSection<T>({
    tab, title, items, renderItem,
  }: {
    tab: SearchTab; title: string; items: T[];
    renderItem: (item: T) => React.ReactNode;
  }) {
    if (!items.length) return null;
    return (
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <p className="text-text-primary text-sm font-semibold">{title}</p>
          <button onClick={() => handleTabChange(tab)}
            className="flex items-center gap-1 text-text-brand text-xs hover:underline">
            {t('seeAll')} {totals[tab] > 0 ? totals[tab] : ''} <ChevronRight className="w-3 h-3" />
          </button>
        </div>
        <div className="space-y-1">{items.slice(0, ALL_LIMIT).map(renderItem)}</div>
      </div>
    );
  }

  // Shared no-results renderer — wraps the feedback primitive with i18n strings.
  // Offer REAL, searchable terms (the user's recent searches + curated categories)
  // rather than a fabricated string mutation of a query that matched nothing.
  const renderNoResults = (q: string) => {
    const seen = new Set<string>([q.trim().toLowerCase()]);
    const suggestions: string[] = [];
    for (const term of [...recentSearches, ...SUGGESTED_CATEGORIES]) {
      const key = term.trim().toLowerCase();
      if (!term.trim() || seen.has(key)) continue;
      seen.add(key);
      suggestions.push(term);
      if (suggestions.length >= 5) break;
    }
    return (
      <NoResults
        query={q}
        title={tf('noResults.title', { query: q })}
        description={tf('noResults.description')}
        suggestions={suggestions}
        suggestionsLabel={tf('noResults.tryInstead')}
        onTrySuggestion={(s) => { setQuery(s); addRecentSearch(s); }}
      />
    );
  };

  const loading = primaryRun.key === currentKey && primaryRun.loading;

  // ── One loading gate for the whole result set ─────────────────────────────
  // The page shows <PageLoader /> until the searches for the current query are
  // in AND — when they came back empty — the automatic fallback variants have
  // settled. Only then do all sections render together, so neither a section
  // popping in nor a "no results" that the fallback then contradicts is ever
  // shown.
  const resultsPending =
    !!query.trim() &&
    (ranKey !== currentKey ||
      primaryRun.key !== currentKey ||
      loading ||
      (fallback.key === currentKey && fallback.running));

  // ── Tab sidebar / pill ──────────────────────────────────────────────────────
  function TabItem({ tab }: { tab: typeof TABS[number] }) {
    const active = activeTab === tab.id;
    const count = tab.id !== 'all' && totals[tab.id] > 0 ? totals[tab.id] : null;
    return (
      <button onClick={() => handleTabChange(tab.id)}
        className={`flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left
          ${active ? 'bg-surface-hover text-text-brand' : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'}`}>
        {tab.icon}
        <span className="flex-1">{tab.label}</span>
        {count !== null && (
          <span className="text-[10px] font-semibold bg-text-brand/10 text-text-brand px-1.5 py-0.5 rounded-full">{count > 999 ? '999+' : count}</span>
        )}
      </button>
    );
  }

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="flex h-app-inner overflow-hidden bg-surface-default">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col gap-1 w-52 shrink-0 border-r border-border-subtle p-3 overflow-y-auto">
        <p className="text-text-secondary text-xs font-semibold uppercase tracking-wide px-1 mb-1">{t('filterBy')}</p>
        {TABS.map((tab) => <TabItem key={tab.id} tab={tab} />)}
      </aside>

      {/* Main content */}
      <div className="flex-1 overflow-y-auto">
        {/* Mobile tab pills */}
        <div className="lg:hidden flex gap-2 overflow-x-auto scrollbar-hide px-4 pt-3 pb-2 border-b border-border-subtle">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            const count = tab.id !== 'all' && totals[tab.id] > 0 ? totals[tab.id] : null;
            return (
              <button key={tab.id} onClick={() => handleTabChange(tab.id)}
                className={`flex items-center gap-1.5 shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors
                  ${active ? 'bg-text-brand text-white border-text-brand' : 'border-border-subtle text-text-secondary hover:bg-surface-hover'}`}>
                {tab.icon}
                {tab.label}
                {count !== null && <span className="ml-0.5">({count > 999 ? '999+' : count})</span>}
              </button>
            );
          })}
        </div>

        <div className="px-4 py-4 w-full max-w-4xl">
          {/* Empty query */}
          {!query.trim() && (
            <EmptyQuery recentSearches={recentSearches} onSearch={(q) => { setQuery(q); addRecentSearch(q); }} />
          )}

          {/* Results — nothing renders until the whole result set is ready */}
          {resultsPending && <PageLoader />}
          {query.trim() && !resultsPending && (
            <>
              {/* ALL tab */}
              {activeTab === 'all' && (() => {
                const dUsers    = users.length    ? users    : fbUsers;
                const dGroups   = groups.length   ? groups   : fbGroups;
                const dComms    = comms.length    ? comms    : fbComms;
                const dAssocs   = assocs.length   ? assocs   : fbAssocs;
                const dProducts = products.length ? products : fbProducts;
                const dServices = services.length ? services : fbServices;
                const dEvents   = events.length   ? events   : fbEvents;
                const dOpps     = opps.length     ? opps     : fbOpps;
                const usingFallback = fallbackQuery && !users.length && !groups.length && !comms.length && !assocs.length && !products.length && !services.length && !events.length && !opps.length;
                const hasAny = dUsers.length || dGroups.length || dComms.length || dAssocs.length || dProducts.length || dServices.length || dEvents.length || dOpps.length;
                return (
                  <div>
                    {usingFallback && fallbackQuery && <FallbackBanner originalQuery={query} fallbackQuery={fallbackQuery} />}
                    {!loading && !hasAny ? (
                      renderNoResults(query)
                    ) : (
                      <>
                        <AllSection tab="people"        title={t('people')}        items={dUsers}    renderItem={(u) => <PeopleCard      key={u.userId} profile={u}      query={query} />} />
                        <AllSection tab="opportunities" title={t('opportunities')} items={dOpps}     renderItem={(o) => <OpportunityCard key={o.id}      opportunity={o} query={query} />} />
                        <AllSection tab="groups"        title={t('groups')}        items={dGroups}   renderItem={(g) => <GroupCard       key={g.id}      group={g}       query={query} />} />
                        <AllSection tab="events"        title={t('events')}        items={dEvents}   renderItem={(e) => <EventCard       key={e.id}      event={e}       query={query} />} />
                        <AllSection tab="marketplace"   title={t('marketplace')}   items={dProducts} renderItem={(p) => <ProductCard     key={p.id}      product={p}     query={query} />} />
                        <AllSection tab="marketplace"   title="Services"           items={dServices} renderItem={(s) => <ServiceCard     key={s.id}      service={s}     query={query} />} />
                        <AllSection tab="communities"   title={t('communities')}   items={dComms}    renderItem={(c) => <CommunityCard   key={c.id}      community={c}   query={query} />} />
                        <AllSection tab="associations"  title={t('associations')}  items={dAssocs}   renderItem={(a) => <AssociationCard key={a.id}      association={a} query={query} />} />
                      </>
                    )}
                  </div>
                );
              })()}

              {/* Individual tabs — each falls back to fb* data when exact results are empty */}
              {activeTab === 'people' && (() => {
                const show = users.length ? users : fbUsers;
                const useFb = !users.length && !!fbUsers.length && !!fallbackQuery;
                return (
                  <div className="space-y-1">
                    {!loading && useFb && fallbackQuery && <FallbackBanner originalQuery={query} fallbackQuery={fallbackQuery} />}
                    {!loading && !show.length && renderNoResults(query)}
                    {show.map((u) => <PeopleCard key={u.userId} profile={u} query={query} />)}
                  </div>
                );
              })()}
              {activeTab === 'groups' && (() => {
                const show = groups.length ? groups : fbGroups;
                const useFb = !groups.length && !!fbGroups.length && !!fallbackQuery;
                return (
                  <div className="space-y-1">
                    {!loading && useFb && fallbackQuery && <FallbackBanner originalQuery={query} fallbackQuery={fallbackQuery} />}
                    {!loading && !show.length && renderNoResults(query)}
                    {show.map((g) => <GroupCard key={g.id} group={g} query={query} />)}
                  </div>
                );
              })()}
              {activeTab === 'communities' && (() => {
                const show = comms.length ? comms : fbComms;
                const useFb = !comms.length && !!fbComms.length && !!fallbackQuery;
                return (
                  <div className="space-y-1">
                    {!loading && useFb && fallbackQuery && <FallbackBanner originalQuery={query} fallbackQuery={fallbackQuery} />}
                    {!loading && !show.length && renderNoResults(query)}
                    {show.map((c) => <CommunityCard key={c.id} community={c} query={query} />)}
                  </div>
                );
              })()}
              {activeTab === 'associations' && (() => {
                const show = assocs.length ? assocs : fbAssocs;
                const useFb = !assocs.length && !!fbAssocs.length && !!fallbackQuery;
                return (
                  <div className="space-y-1">
                    {!loading && useFb && fallbackQuery && <FallbackBanner originalQuery={query} fallbackQuery={fallbackQuery} />}
                    {!loading && !show.length && renderNoResults(query)}
                    {show.map((a) => <AssociationCard key={a.id} association={a} query={query} />)}
                  </div>
                );
              })()}
              {activeTab === 'marketplace' && (() => {
                const showP = products.length ? products : fbProducts;
                const showS = services.length ? services : fbServices;
                const useFb = !products.length && !services.length && (!!fbProducts.length || !!fbServices.length) && !!fallbackQuery;
                return (
                  <div className="space-y-1">
                    {!loading && useFb && fallbackQuery && <FallbackBanner originalQuery={query} fallbackQuery={fallbackQuery} />}
                    {!loading && !showP.length && !showS.length && renderNoResults(query)}
                    {showP.map((p) => <ProductCard key={p.id} product={p} query={query} />)}
                    {showS.map((s) => <ServiceCard key={s.id} service={s} query={query} />)}
                  </div>
                );
              })()}
              {activeTab === 'events' && (() => {
                const show = events.length ? events : fbEvents;
                const useFb = !events.length && !!fbEvents.length && !!fallbackQuery;
                return (
                  <div className="space-y-1">
                    {!loading && useFb && fallbackQuery && <FallbackBanner originalQuery={query} fallbackQuery={fallbackQuery} />}
                    {!loading && !show.length && renderNoResults(query)}
                    {show.map((e) => <EventCard key={e.id} event={e} query={query} />)}
                  </div>
                );
              })()}
              {activeTab === 'opportunities' && (() => {
                const show = opps.length ? opps : fbOpps;
                const useFb = !opps.length && !!fbOpps.length && !!fallbackQuery;
                return (
                  <div className="space-y-1">
                    {!loading && useFb && fallbackQuery && <FallbackBanner originalQuery={query} fallbackQuery={fallbackQuery} />}
                    {!loading && !show.length && renderNoResults(query)}
                    {show.map((o) => <OpportunityCard key={o.id} opportunity={o} query={query} />)}
                  </div>
                );
              })()}

              {/* Load more */}
              {activeTab !== 'all' && !loading && hasMore() && (
                <div className="flex justify-center mt-6">
                  <button onClick={handleLoadMore}
                    className="px-6 py-2 rounded-full border border-border-subtle text-text-secondary text-sm hover:bg-surface-hover transition-colors">
                    {t('loadMore')}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
