import Link from 'next/link';
import type { Metadata } from 'next';
import { getLegislativeActivity } from '@/lib/civic/activity';
import { listPlaces, listStoredBills } from '@/lib/civic/storedBills';
import { ActivitySparkBars, LevelBreakdownBars } from '@/components/civic/ActivityChartSvg';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bills You Can Vote On | Uniting the People',
  description:
    'Browse real federal, state, county, and city legislation sourced directly from official records. Search by topic or bill number and cast your vote.',
};

interface PageProps {
  searchParams?: Promise<{ place?: string; level?: string; q?: string; includeProcedural?: string }>;
}

const LEVELS = [
  { key: '', label: 'All levels' },
  { key: 'federal', label: 'Federal' },
  { key: 'state', label: 'State' },
  { key: 'county', label: 'County' },
  { key: 'municipal', label: 'City' },
] as const;

const TOPICS = ['Housing', 'Transit', 'Zoning', 'Climate', 'Healthcare'] as const;

const chip: React.CSSProperties = {
  marginRight: '0.5rem',
  marginBottom: '0.35rem',
  display: 'inline-block',
  whiteSpace: 'nowrap',
  padding: '0.25rem 0.65rem',
  borderRadius: '999px',
  border: '1px solid var(--border, #E1EAEC)',
  background: 'var(--surface, #FFFFFF)',
  fontSize: '0.84rem',
};

const activeChip: React.CSSProperties = {
  ...chip,
  background: 'var(--primary-soft, #E2F3F7)',
  border: '1px solid var(--primary, #17A6C8)',
  color: 'var(--primary-deep, #0E7C96)',
  fontWeight: 600,
};

function buildHref(params: { place?: string; level?: string; q?: string; includeProcedural?: boolean }): string {
  const sp = new URLSearchParams();
  if (params.level) sp.set('level', params.level);
  if (params.place) sp.set('place', params.place);
  if (params.q) sp.set('q', params.q);
  if (params.includeProcedural) sp.set('includeProcedural', '1');
  const qs = sp.toString();
  return qs ? `/bills?${qs}` : '/bills';
}

export default async function BillsPage({ searchParams }: PageProps) {
  const sp = (await searchParams) ?? {};
  const place = sp.place;
  const level = sp.level?.toLowerCase();
  const q = sp.q?.trim();
  const includeProcedural = sp.includeProcedural === '1';
  const hasExtraFilters = Boolean(level || q || includeProcedural);

  const [bills, places, activity] = await Promise.all([
    hasExtraFilters
      ? listStoredBills(50, undefined, place, { level, q, includeProcedural })
      : listStoredBills(50, undefined, place),
    listPlaces(),
    getLegislativeActivity(undefined, undefined, { placeId: place, level, q }),
  ]);

  return (
    <div style={{ padding: '2rem 1.25rem', maxWidth: 960, margin: '0 auto' }}>
      <header style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 'bold', marginBottom: '0.5rem', color: 'var(--ink, #082A33)' }}>
          Bills you can vote on
        </h1>
        <p style={{ marginBottom: '0.75rem', color: 'var(--ink-soft, #2A4750)' }}>
          Real legislation pulled from federal, state, county, and city records. Each bill links directly to its official
          source and keeps its permanent record ID —{' '}
          <Link href="/coverage" style={{ color: 'var(--primary-deep, #0E7C96)', textDecoration: 'underline' }}>
            see which places are covered
          </Link>
          {' · '}
          <Link href="/audit" style={{ color: 'var(--primary-deep, #0E7C96)', textDecoration: 'underline' }}>
            scan bills for omnibus riders &amp; procurement fraud risks
          </Link>
          .
        </p>
      </header>

      <nav aria-label="Filter by government level" style={{ marginBottom: '1rem', display: 'flex', flexWrap: 'wrap' }}>
        {LEVELS.map((lv) => {
          const isCurrent = (level ?? '') === lv.key;
          return (
            <Link
              key={lv.key || 'all'}
              href={buildHref({ level: lv.key || undefined, q, includeProcedural })}
              style={isCurrent ? activeChip : chip}
              aria-current={isCurrent ? 'page' : undefined}
            >
              {lv.label}
            </Link>
          );
        })}
      </nav>

      <form
        method="GET"
        action="/bills"
        role="search"
        aria-label="Search bills by keyword or bill number"
        style={{
          display: 'flex',
          gap: '0.5rem',
          flexWrap: 'wrap',
          marginBottom: '0.75rem',
        }}
      >
        {level ? <input type="hidden" name="level" value={level} /> : null}
        {place ? <input type="hidden" name="place" value={place} /> : null}
        {includeProcedural ? <input type="hidden" name="includeProcedural" value="1" /> : null}
        <input
          type="search"
          name="q"
          defaultValue={q ?? ''}
          placeholder="Search by topic or exact bill number (e.g. HR.1, AB-12, housing)…"
          aria-label="Search bills"
          style={{
            flex: '1 1 260px',
            padding: '0.55rem 0.85rem',
            borderRadius: 'var(--r-sm, 9px)',
            border: '1px solid var(--border-2, #CCDADD)',
            background: 'var(--surface, #FFFFFF)',
            fontSize: '0.92rem',
          }}
        />
        <button type="submit" className="btn btn-primary btn-sm">
          Search
        </button>
        {q ? (
          <Link href={buildHref({ level, place })} className="btn btn-ghost btn-sm">
            Clear
          </Link>
        ) : null}
      </form>

      <div aria-label="Popular topics" style={{ marginBottom: '1rem', fontSize: '0.82rem', color: 'var(--muted, #5E7A82)' }}>
        <span style={{ marginRight: '0.5rem' }}>Topics:</span>
        {TOPICS.map((topic) => (
          <Link
            key={topic}
            href={buildHref({ level, place, q: topic.toLowerCase(), includeProcedural })}
            style={q?.toLowerCase() === topic.toLowerCase() ? activeChip : chip}
          >
            {topic}
          </Link>
        ))}
        <Link
          href={buildHref({ level, place, q, includeProcedural: !includeProcedural })}
          style={includeProcedural ? activeChip : chip}
        >
          {includeProcedural ? 'Hide procedural' : 'Show procedural'}
        </Link>
      </div>

      {places.length > 0 && (
        <nav aria-label="Filter by place" style={{ marginBottom: '1.25rem', lineHeight: 1.9, fontSize: 14 }}>
          <Link href={buildHref({ level, q, includeProcedural })} style={place ? chip : activeChip} aria-current={place ? undefined : 'page'}>
            All places
          </Link>
          {places.map((p) => (
            <Link
              key={p.id}
              href={buildHref({ place: p.id, q, includeProcedural })}
              style={p.id === place ? activeChip : chip}
              aria-current={p.id === place ? 'page' : undefined}
            >
              {p.name}
            </Link>
          ))}
        </nav>
      )}

      {activity.total > 0 && (
        <section
          aria-label="Legislative activity overview"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '1rem',
            padding: '1rem 1.25rem',
            marginBottom: '1.5rem',
            background: 'var(--surface, #FFFFFF)',
            border: '1px solid var(--border, #E1EAEC)',
            borderRadius: 'var(--r-md, 13px)',
          }}
        >
          <ActivitySparkBars buckets={activity.monthly} />
          <LevelBreakdownBars levels={activity.byLevel} title="Stored bills by level" />
        </section>
      )}

      {bills.length === 0 ? (
        place || hasExtraFilters ? (
          <p style={{ color: 'var(--muted, #5E7A82)' }}>
            No stored bills match your current filters.{' '}
            <Link href="/bills" style={{ color: 'var(--primary-deep, #0E7C96)', textDecoration: 'underline' }}>
              Clear filters
            </Link>
          </p>
        ) : (
          <p style={{ color: 'var(--muted, #5E7A82)' }}>No bills have been stored yet.</p>
        )
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {bills.map((b) => (
            <li
              key={b.id}
              style={{
                padding: '0.9rem 0',
                borderBottom: '1px solid var(--border, #E1EAEC)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem', flexWrap: 'wrap' }}>
                <Link href={`/bill/${b.id}`} style={{ fontWeight: 600, color: 'var(--ink, #082A33)' }}>
                  {b.title}
                </Link>
                <Link
                  href={`/bill/${b.id}`}
                  style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--primary-deep, #0E7C96)', whiteSpace: 'nowrap' }}
                >
                  Vote &amp; timeline →
                </Link>
              </div>
              <div style={{ fontSize: 13, color: 'var(--muted, #5E7A82)', marginTop: '0.2rem' }}>
                {[b.place, b.number, b.status].filter(Boolean).join(' · ')}
              </div>
              {b.lastActionDate && b.lastActionText ? (
                <div style={{ fontSize: 12, color: 'var(--ink-soft, #2A4750)', marginTop: '0.2rem' }}>
                  Latest confirmed action ({b.lastActionDate}): {b.lastActionText}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
