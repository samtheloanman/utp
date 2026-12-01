import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const limit = Math.min(parseInt(searchParams.get('limit') || '20', 10), 50);
    const status = searchParams.get('status') || 'active';

    const { data: proposals, error: propError } = await supabase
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
          vote_count
        )
      `)
      .eq('kind', 'data_poll')
      .eq('status', status)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (propError) {
      console.error('ballot list fetch failed', { code: (propError as { code?: string }).code });
      return NextResponse.json({ ballots: [], error: 'Failed to fetch ballots' }, { status: 500 });
    }

    if (!proposals || proposals.length === 0) {
      return NextResponse.json({ ballots: [], total: 0, timestamp: new Date().toISOString() });
    }

    const proposalIds = proposals.map((p) => p.id);

    const { data: cohortCounts, error: cohortError } = await supabase
      .from('civic_proposal_option_cohorts')
      .select('proposal_id, option_id, cohort, vote_count')
      .in('proposal_id', proposalIds);

    if (cohortError) {
      console.error('cohort counts fetch failed', { code: (cohortError as { code?: string }).code });
    }

    const cohortMap = new Map<string, Map<string, Record<string, number>>>();
    if (cohortCounts) {
      for (const row of cohortCounts) {
        const { proposal_id, option_id, cohort, vote_count } = row;
        if (!cohortMap.has(proposal_id)) cohortMap.set(proposal_id, new Map());
        const optionMap = cohortMap.get(proposal_id)!;
        if (!optionMap.has(option_id)) optionMap.set(option_id, { global: 0, in_country: 0, displaced_diaspora: 0 });
        optionMap.get(option_id)![cohort] = vote_count;
      }
    }

    const { data: totals, error: totalsError } = await supabase
      .from('civic_proposals')
      .select('id, civic_proposal_option_cohorts (cohort, vote_count)')
      .in('id', proposalIds);

    const totalsMap = new Map<string, Record<string, number>>();
      if (!totalsError && totals) {
        for (const row of totals as Array<{ id: string; civic_proposal_option_cohorts: Array<{ cohort: string; vote_count: number }> }>) {
          const totalsByCohort: Record<string, number> = { global: 0, in_country: 0, displaced_diaspora: 0 };
          if (row.civic_proposal_option_cohorts) {
            for (const c of row.civic_proposal_option_cohorts) {
              totalsByCohort[c.cohort] = (totalsByCohort[c.cohort] || 0) + c.vote_count;
            }
          }
          totalsMap.set(row.id, totalsByCohort);
        }
      }

    const ballots = proposals.map((p: { id: string; title: string; description: string | null; category: string; civic_proposal_options: Array<{ id: string; option_key: string; option_text: string; vote_count: number }>; created_at: string; closes_at: string | null }) => {
      const options = (p.civic_proposal_options || []).map((o) => ({
        id: o.id,
        option_key: o.option_key,
        option_text: o.option_text,
        vote_count: o.vote_count,
        cohort_counts: cohortMap.get(p.id)?.get(o.id) || { global: 0, in_country: 0, displaced_diaspora: 0 },
      }));

      return {
        id: p.id,
        title: p.title,
        description: p.description,
        category: p.category,
        options,
        cohort_totals: totalsMap.get(p.id) || { global: 0, in_country: 0, displaced_diaspora: 0 },
        created_at: p.created_at,
        closes_at: p.closes_at,
      };
    });

    return NextResponse.json({
      ballots,
      total: ballots.length,
      timestamp: new Date().toISOString(),
    });
  } catch (e) {
    console.error('ballot list handler failed', e);
    return NextResponse.json({ ballots: [], error: 'Internal Server Error' }, { status: 500 });
  }
}