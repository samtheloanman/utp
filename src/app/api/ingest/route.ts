import { NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { congressAdapter } from '@/lib/civic/congress';
import { openStatesAdapter } from '@/lib/civic/openstates';
import { isFrozenLegistarClient } from '@/lib/civic/freshness';
import { mapWithConcurrency } from '@/lib/civic/http';
import { LEGISTAR_JURISDICTIONS, legistarAdapter, type LegistarJurisdiction } from '@/lib/civic/legistar';
import {
  congressTarget,
  ingestBills,
  legistarTarget,
  markSourceStale,
  openStatesCaTarget,
  type IngestOutcome,
} from '@/lib/civic/ingest';

export const runtime = 'nodejs';
export const maxDuration = 60;
const PER_PLACE = 10;
const INGEST_CONCURRENCY = 4;
const INGEST_JITTER_MS = process.env.NODE_ENV === 'test' ? 0 : 75;
const FOUR_LEVEL_LOCAL_SLUGS = new Set(['lacounty', 'seattle']);

type IngestJobResult = { place: string } & IngestOutcome;

interface IngestJob {
  place: string;
  run: (db: SupabaseClient) => Promise<IngestJobResult>;
}

function legistarJob(j: LegistarJurisdiction, explicitLocal: boolean): IngestJob {
  return {
    place: j.client,
    async run(db) {
      if (!explicitLocal && isFrozenLegistarClient(j.client)) {
        if (typeof markSourceStale === 'function') {
          await markSourceStale(db, legistarTarget(j).sourceSlug, 'Frozen Legistar endpoint (archived)');
        }
        return { place: j.client, ok: false, error: 'stale/archived endpoint' };
      }
      const fetched = await legistarAdapter(j).fetchBills({ limit: PER_PLACE });
      return { place: j.client, ...(await ingestBills(db, legistarTarget(j), fetched)) };
    },
  };
}

/**
 * Pulls recent legislation across 4 levels (federal, state, county, municipal)
 * and stores it so bills get stable UUIDs and populated bill_actions.
 * Called by Vercel Cron (GET) or by hand (POST), both with `Authorization: Bearer $CRON_SECRET`.
 * Query params:
 *   - `?local=<client>` limits to one Legistar place
 *   - `?level=federal|state|county|municipal` limits to one government level
 *   - `?slice=4level` runs the 4-level vertical slice (US Congress + CA + LA County + Seattle)
 */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!secret || !serviceKey || !url) return NextResponse.json({ message: 'Ingest is not configured' }, { status: 503 });
  if (req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const params = new URL(req.url).searchParams;
  const local = params.get('local')?.toLowerCase() ?? null;
  const level = params.get('level')?.toLowerCase() ?? null;
  const slice = params.get('slice')?.toLowerCase() ?? null;

  if (level && !['federal', 'state', 'county', 'municipal'].includes(level)) {
    return NextResponse.json({ message: 'Unknown level' }, { status: 400 });
  }

  const jobs: IngestJob[] = [];

  if (local) {
    const places = LEGISTAR_JURISDICTIONS.filter((j) => j.client === local);
    if (places.length === 0) return NextResponse.json({ message: 'Unknown place' }, { status: 400 });
    for (const j of places) jobs.push(legistarJob(j, true));
  } else {
    const includeFederal =
      level === 'federal' || slice === '4level' || (!level && Boolean(process.env.CONGRESS_API_KEY));
    const includeState =
      level === 'state' || slice === '4level' || (!level && Boolean(process.env.OPENSTATES_API_KEY));

    if (includeFederal) {
      jobs.push({
        place: 'congress-gov',
        async run(db) {
          const fetched = await congressAdapter({ apiKey: process.env.CONGRESS_API_KEY }).fetchBills({ limit: PER_PLACE });
          return { place: 'congress-gov', ...(await ingestBills(db, congressTarget(), fetched)) };
        },
      });
    }

    if (includeState) {
      jobs.push({
        place: 'openstates-ca',
        async run(db) {
          const fetched = await openStatesAdapter({ apiKey: process.env.OPENSTATES_API_KEY }).fetchBills({ limit: PER_PLACE });
          return { place: 'openstates-ca', ...(await ingestBills(db, openStatesCaTarget(), fetched)) };
        },
      });
    }

    const includeLocal = !level || level === 'county' || level === 'municipal';
    if (includeLocal) {
      let places = [...LEGISTAR_JURISDICTIONS];
      if (slice === '4level') {
        places = places.filter((j) => FOUR_LEVEL_LOCAL_SLUGS.has(j.client));
      } else if (level === 'county') {
        places = places.filter((j) => j.ocdId.includes('/county:'));
      } else if (level === 'municipal') {
        places = places.filter((j) => j.ocdId.includes('/place:'));
      }
      for (const j of places) jobs.push(legistarJob(j, false));
    }
  }

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const results = await mapWithConcurrency(
    jobs,
    INGEST_CONCURRENCY,
    (job) => job.run(db),
    INGEST_JITTER_MS,
  );
  const stored = results.reduce((n, r) => n + (r.ok ? r.stored : 0), 0);
  return NextResponse.json({ stored, results });
}

export const GET = handle;
export const POST = handle;
