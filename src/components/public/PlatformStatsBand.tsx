import { seoGraphQL } from '@/lib/seoFetch';

/**
 * "Platform in numbers" band for the public welcome and about pages.
 *
 * Server component: reads the live totals from the public `platformStats`
 * query at render time (ISR, refreshed every 10 minutes; the gateway caches
 * them too). A number the API could not supply, or one that is still zero, is
 * left out rather than shown as a made-up figure; with nothing to show the
 * band is not rendered at all.
 */

const PLATFORM_STATS_QUERY = /* GraphQL */ `
  query PublicPlatformStats {
    platformStats {
      countries
      members
      associations
      vendors
    }
  }
`;

type PlatformStatsData = {
  platformStats?: {
    countries?: number | null;
    members?: number | null;
    associations?: number | null;
    vendors?: number | null;
  } | null;
};

const REVALIDATE_SECONDS = 600;

/**
 * Exact below 1,000; above that, rounded DOWN to one decimal with a "+" so the
 * figure never overstates (10,960 → "10.9K+", 2,000 → "2K+").
 */
export function formatStat(n: number): string {
  if (n < 1000) return n.toLocaleString('en');
  const [divisor, suffix] = n < 1_000_000 ? [1000, 'K'] : [1_000_000, 'M'];
  const floored = Math.floor((n / divisor) * 10) / 10;
  return `${floored.toLocaleString('en', { maximumFractionDigits: 1 })}${suffix}+`;
}

export default async function PlatformStatsBand() {
  const data = await seoGraphQL<PlatformStatsData>(PLATFORM_STATS_QUERY, {}, REVALIDATE_SECONDS);
  const s = data?.platformStats;

  const stats = [
    { value: s?.countries, label: 'Countries represented' },
    { value: s?.members, label: 'Community members' },
    { value: s?.associations, label: 'Associations' },
    { value: s?.vendors, label: 'Vendors & partners' },
  ].filter((stat): stat is { value: number; label: string } =>
    typeof stat.value === 'number' && Number.isFinite(stat.value) && stat.value > 0,
  );

  if (stats.length === 0) return null;

  return (
    <section className="border-b border-border-subtle bg-surface-subtle">
      <div className="mx-auto max-w-5xl px-6 py-8">
        <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label}>
              <dt className="text-3xl font-black text-text-brand">{formatStat(stat.value)}</dt>
              <dd className="mt-1 text-sm font-medium text-text-secondary">{stat.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
