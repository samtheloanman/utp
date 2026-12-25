import { NextRequest, NextResponse } from 'next/server';
import { SEEDED_PRIORITY_BALLOTS } from '@/data/priorityBallots';
import { hasLiveSupabaseEnv } from '@/lib/civic/voterSession';
import { supabase } from '@/lib/supabase';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RawOptionRow {
  id: string;
  option_key: string;
  option_text: string;
  sort_order?: number;
  vote_count: number;
}

interface RawProposalRow {
  id: string;
  title: string;
  description: string | null;
  category: string;
  civic_proposal_options: RawOptionRow[];
  created_at: string;
  closes_at: string | null;
}

interface RawCohortRow {
  proposal_id: string;
  option_id: string;
  cohort: string;
  vote_count: number;
}

function emptyCohorts(): Record<string, number> {
  return { global: 0, in_country: 0, displaced_diaspora: 0 };
}

function isPlaceholderSupabaseClient(): boolean {
  if (hasLiveSupabaseEnv()) return false;
  const clientUrl = (supabase as unknown as { supabaseUrl?: unknown })?.supabaseUrl;
  return (
    typeof clientUrl === 'string' &&
    (clientUrl.includes('placeholder.supabase.co') || clientUrl.includes('your-project.supabase.co'))
  );
}

function buildOfflineBallotResponse(id: string | null, status: string, limit: number) {
  const filtered = SEEDED_PRIORITY_BALLOTS.filter((b) =>
    id ? b.id.toLowerCase() === id.toLowerCase() : b.status === status,
  )
    .slice(0, limit)
    .map((b) => ({
      id: b.id,
      title: b.title,
      description: b.description,
      category: b.category,
      options: b.options.map((o) => ({
        id: o.id,
        option_key: o.option_key,
        option_text: o.option_text,
        vote_count: o.vote_count,
        cohort_counts: { ...o.cohort_counts },
      })),
      cohort_totals: { ...b.cohort_totals },
      created_at: b.created_at,
      closes_at: b.closes_at,
    }));

  return NextResponse.json({
    ballots: filtered,
    total: filtered.length,
    timestamp: new Date().toISOString(),
  });
}

function aggregateCohorts(rows: readonly RawCohortRow[] | null) {
  const cohortMap = new Map<string, Map<string, Record<string, number>>>();
  const totalsMap = new Map<string, Record<string, number>>();
  for (const row of rows ?? []) {
    if (!cohortMap.has(row.proposal_id)) cohortMap.set(row.proposal_id, new Map());
    const optionMap = cohortMap.get(row.proposal_id)!;
    if (!optionMap.has(row.option_id)) optionMap.set(row.option_id, emptyCohorts());
    optionMap.get(row.option_id)![row.cohort] = row.vote_count;

    const byCohort = totalsMap.get(row.proposal_id) ?? emptyCohorts();
    byCohort[row.cohort] = (byCohort[row.cohort] || 0) + row.vote_count;
    totalsMap.set(row.proposal_id, byCohort);
  }
  return { cohortMap, totalsMap };
}

function serializeDbProposals(
  proposals: readonly RawProposalRow[],
  cohortCounts: readonly RawCohortRow[] | null,
) {
  const { cohortMap, totalsMap } = aggregateCohorts(cohortCounts);
  return proposals.map((p) => {
    const sortedOptions = [...(p.civic_proposal_options || [])].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
    );
    const options = sortedOptions.map((o) => ({
      id: o.id,
      option_key: o.option_key,
      option_text: o.option_text,
      vote_count: o.vote_count,
      cohort_counts: cohortMap.get(p.id)?.get(o.id) || emptyCohorts(),
    }));
    return {
      id: p.id,
      title: p.title,
      description: p.description,
      category: p.category,
      options,
      cohort_totals: totalsMap.get(p.id) || emptyCohorts(),
      created_at: p.created_at,
      closes_at: p.closes_at,
    };
  });
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const parsedLimit = parseInt(searchParams.get('limit') || '20', 10);
  const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 50) : 20;
  const status = searchParams.get('status') || 'active';
  const id = searchParams.get('id');
  if (id !== null && !UUID_RE.test(id)) {
    return NextResponse.json({ ballots: [], error: 'id must be a valid UUID' }, { status: 400 });
  }
  if (isPlaceholderSupabaseClient()) {
    return buildOfflineBallotResponse(id, status, limit);
  }

  try {
    const base = supabase
      .from('civic_proposals')
      .select(`
        id,
        title,
        description,
        category,
        created_at,
        closes_at,
        civic_proposal_options!inner (
          id,
          option_key,
          option_text,
          sort_order,
          vote_count
        )
      `)
      .eq('kind', 'data_poll');

    const scoped = id ? base.eq('id', id).neq('status', 'draft') : base.eq('status', status);
    const { data: proposals, error: propError } = await scoped
      .order('created_at', { ascending: false })
      .limit(limit);

    if (propError) {
      if (!hasLiveSupabaseEnv()) {
        return buildOfflineBallotResponse(id, status, limit);
      }
      console.error('ballot list fetch failed', { code: (propError as { code?: string }).code });
      return NextResponse.json({ ballots: [], error: 'Failed to fetch ballots' }, { status: 500 });
    }

    if (!proposals || proposals.length === 0) {
      return NextResponse.json({ ballots: [], total: 0, timestamp: new Date().toISOString() });
    }

    const { data: cohortCounts, error: cohortError } = await supabase
      .from('civic_proposal_option_cohorts')
      .select('proposal_id, option_id, cohort, vote_count')
      .in('proposal_id', proposals.map((p) => p.id));

    if (cohortError) {
      console.error('cohort counts fetch failed', { code: (cohortError as { code?: string }).code });
    }

    const ballots = serializeDbProposals(
      proposals as unknown as RawProposalRow[],
      (cohortCounts as RawCohortRow[] | null) ?? null,
    );

    return NextResponse.json({
      ballots,
      total: ballots.length,
      timestamp: new Date().toISOString(),
    });
  } catch (e) {
    if (!hasLiveSupabaseEnv()) {
      return buildOfflineBallotResponse(id, status, limit);
    }
    console.error('ballot list handler failed', e);
    return NextResponse.json({ ballots: [], error: 'Internal Server Error' }, { status: 500 });
  }
}
