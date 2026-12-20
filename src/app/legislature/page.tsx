import Link from 'next/link';
import { getLegislature, getLocalLegislature, getStateLegislature } from '@/lib/civic/legislature';
import { isFrozenLegistarClient } from '@/lib/civic/legistar';
import { DataStatusBadge } from '@/components/ui/DataStatusBadge';

export const dynamic = 'force-dynamic';

interface LegislatureResponse {
  status: 'live' | 'stale' | 'unavailable' | 'not_integrated';
  fetchedAt: string | null;
  source: { name: string; url: string };
  items: Array<{
    externalId: string;
    number: string;
    title: string;
    status: string;
    sourceUrl: string;
    introducedDate?: string | null;
    matterType?: string | null;
  }>;
  jurisdiction?: { name: string } | null;
}

interface PageProps {
  searchParams?: Promise<{ local?: string; level?: string; state?: string }>;
}

function formatUtcTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  }).format(d);
}

const navChip: React.CSSProperties = {
  display: 'inline-block',
  marginRight: '0.5rem',
  marginBottom: '0.35rem',
  padding: '0.25rem 0.65rem',
  borderRadius: '999px',
  border: '1px solid var(--border, #E1EAEC)',
  background: 'var(--surface, #FFFFFF)',
  fontSize: '0.84rem',
};

export default async function LegislaturePage({ searchParams }: PageProps) {
  const sp = (await searchParams) ?? {};
  const local = sp.local;
  const level = sp.level?.toLowerCase();
  const state = sp.state?.toUpperCase();

  const data: LegislatureResponse = local
    ? await getLocalLegislature(local)
    : level === 'state' || state
      ? await getStateLegislature(state ?? 'CA')
      : await getLegislature('US');

  const place = data.jurisdiction?.name;
  const isArchivedLocal = Boolean(local && isFrozenLegistarClient(local));
  const status = isArchivedLocal && data.status === 'live' ? 'stale' : data.status;

  const fetchedLabel = data.fetchedAt ? formatUtcTimestamp(data.fetchedAt) : null;

  return (
    <div style={{ padding: '2rem 1.25rem', maxWidth: 960, margin: '0 auto' }}>
      <h1 style={{ fontSize: '2rem', fontWeight: 'bold', marginBottom: '0.75rem', color: 'var(--ink, #082A33)' }}>
        {place ? `Legislature: ${place}` : 'Legislature'}
      </h1>

      <nav aria-label="Switch government level" style={{ marginBottom: '1rem' }}>
        <Link href="/legislature" style={navChip}>US Congress (Federal)</Link>
        <Link href="/legislature?level=state&state=CA" style={navChip}>California (State)</Link>
        <Link href="/legislature?local=lacounty" style={navChip}>Los Angeles County</Link>
        <Link href="/legislature?local=seattle" style={navChip}>Seattle</Link>
        <Link href="/legislature?local=boston" style={navChip}>Boston</Link>
        <Link href="/coverage" style={navChip}>Browse cities and counties</Link>
        <Link href="/bills" style={navChip}>Vote on stored bills</Link>
      </nav>

      {isArchivedLocal ? (
        <div
          role="note"
          style={{
            marginBottom: '1rem',
            padding: '0.7rem 1rem',
            borderRadius: 'var(--r-sm, 9px)',
            background: 'var(--accent-soft, #F7EDD6)',
            border: '1px solid var(--accent, #C9952F)',
            fontSize: '0.88rem',
            color: 'var(--ink, #082A33)',
          }}
        >
          This municipal Legistar endpoint is currently flagged as stale/archived because upstream records have stopped
          updating. Previously stored records keep their permanent IDs.
        </div>
      ) : null}

      <p style={{ marginBottom: '0.5rem' }}>
        <DataStatusBadge status={status} fetchedAt={fetchedLabel} />
      </p>
      {fetchedLabel && (
        <p style={{ fontSize: '0.88rem', color: 'var(--muted, #5E7A82)', marginBottom: '1rem' }}>
          Fetched: {fetchedLabel} from {data.source.name}
        </p>
      )}
      {data.items.length > 0 ? (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {data.items.map((b) => (
            <li
              key={b.externalId}
              style={{ padding: '0.7rem 0', borderBottom: '1px solid var(--border, #E1EAEC)' }}
            >
              <a
                href={b.sourceUrl}
                style={{ fontWeight: 600, color: 'var(--primary-deep, #0E7C96)', marginRight: '0.5rem' }}
              >
                {b.number}
              </a>{' '}
              <span>{b.title}</span>{' '}
              <span style={{ color: 'var(--muted, #5E7A82)', fontSize: '0.88rem' }}>
                ({b.status})
                {b.matterType ? ` · ${b.matterType}` : ''}
                {b.introducedDate ? ` · ${b.introducedDate}` : ''}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p style={{ color: 'var(--muted, #5E7A82)' }}>No bills to display.</p>
      )}
    </div>
  );
}
