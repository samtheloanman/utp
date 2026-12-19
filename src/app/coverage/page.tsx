import Link from 'next/link';
import { isFrozenLegistarClient, LEGISTAR_JURISDICTIONS, type LegistarJurisdiction } from '@/lib/civic/legistar';
import { LevelBreakdownBars } from '@/components/civic/ActivityChartSvg';

const STATE_NAMES: Record<string, string> = {
  az: 'Arizona', ca: 'California', co: 'Colorado', fl: 'Florida', ky: 'Kentucky', ma: 'Massachusetts',
  md: 'Maryland', mi: 'Michigan', mo: 'Missouri', nc: 'North Carolina', oh: 'Ohio', pa: 'Pennsylvania',
  tn: 'Tennessee', tx: 'Texas', wa: 'Washington', wi: 'Wisconsin',
};

const stateOf = (j: LegistarJurisdiction): string => j.ocdId.match(/state:([a-z]{2})/)?.[1] ?? '';

function groupByState(): Array<[string, LegistarJurisdiction[]]> {
  const groups = new Map<string, LegistarJurisdiction[]>();
  for (const j of LEGISTAR_JURISDICTIONS) {
    const name = STATE_NAMES[stateOf(j)] ?? stateOf(j).toUpperCase();
    groups.set(name, [...(groups.get(name) ?? []), j]);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export default function CoveragePage() {
  const activeCounties = LEGISTAR_JURISDICTIONS.filter(
    (j) => !isFrozenLegistarClient(j.client) && j.ocdId.includes('/county:'),
  ).length;
  const activeCities = LEGISTAR_JURISDICTIONS.filter(
    (j) => !isFrozenLegistarClient(j.client) && j.ocdId.includes('/place:'),
  ).length;
  const staleCount = LEGISTAR_JURISDICTIONS.filter((j) => isFrozenLegistarClient(j.client)).length;

  const coverageLevels = [
    { level: 'federal' as const, label: 'Federal', count: 1 },
    { level: 'state' as const, label: 'State', count: 1 },
    { level: 'county' as const, label: 'County', count: activeCounties },
    { level: 'municipal' as const, label: 'City', count: activeCities },
  ];

  return (
    <div style={{ padding: '2rem 1.25rem', maxWidth: 960, margin: '0 auto' }}>
      <h1 style={{ fontSize: '2rem', fontWeight: 'bold', marginBottom: '0.75rem', color: 'var(--ink, #082A33)' }}>
        Government legislation coverage
      </h1>
      <p style={{ color: 'var(--ink-soft, #2A4750)', marginBottom: '1rem' }}>
        Federal, state, county, and city sources whose legislation UtP can read from the source. Places not listed here
        are not integrated yet. Confirmed-active endpoints are separated from stale/archived endpoints ({staleCount}{' '}
        archived). Each page shows when its data was fetched.{' '}
        <Link href="/bills" style={{ color: 'var(--primary-deep, #0E7C96)', textDecoration: 'underline' }}>
          Browse stored bills
        </Link>
        .
      </p>

      <section
        aria-label="Coverage summary across 4 levels"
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
        <div>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.5rem' }}>Federal &amp; State</h2>
          <ul style={{ margin: 0, paddingLeft: '1.1rem', lineHeight: 1.8 }}>
            <li>
              <Link href="/legislature" style={{ color: 'var(--primary-deep, #0E7C96)', textDecoration: 'underline' }}>
                United States Congress
              </Link>{' '}
              <span style={{ fontSize: '0.8rem', color: 'var(--muted, #5E7A82)' }}>(Federal · Congress.gov)</span>
            </li>
            <li>
              <Link
                href="/legislature?level=state&state=CA"
                style={{ color: 'var(--primary-deep, #0E7C96)', textDecoration: 'underline' }}
              >
                California Legislature
              </Link>{' '}
              <span style={{ fontSize: '0.8rem', color: 'var(--muted, #5E7A82)' }}>(State · Open States)</span>
            </li>
          </ul>
        </div>
        <LevelBreakdownBars levels={coverageLevels} title="Confirmed-active sources by level" />
      </section>

      {groupByState().map(([state, places]) => (
        <section key={state} style={{ marginTop: '1.5rem' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '0.5rem' }}>{state}</h2>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {places.map((j) => {
              const isStale = isFrozenLegistarClient(j.client);
              return (
                <li
                  key={j.client}
                  style={{
                    padding: '0.35rem 0',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.6rem',
                  }}
                >
                  <a
                    href={`/legislature?local=${j.client}`}
                    style={{ color: 'var(--primary-deep, #0E7C96)', fontWeight: 500 }}
                  >
                    {j.name}
                  </a>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      padding: '0.1rem 0.5rem',
                      borderRadius: '999px',
                      background: isStale ? 'var(--accent-soft, #F7EDD6)' : 'var(--primary-soft, #E2F3F7)',
                      color: isStale ? 'var(--ink, #082A33)' : 'var(--primary-deep, #0E7C96)',
                    }}
                  >
                    {isStale ? 'Archived / stale' : 'Confirmed active'}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
